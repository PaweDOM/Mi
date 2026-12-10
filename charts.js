// ============================= WYKRESY FUNDUSZU =============================
//
// Wykres liniowy (SVG) z dymkiem pod palcem / kursorem i zakresami
// 1M / 3M / 1R / Wszystko. Dane historyczne:
//   - kursy ETF i akcji: prices-history.json (zapisuje automat na GitHubie)
//   - EUR/PLN, USD/PLN i złoto: API NBP (zakresy do 367 dni na zapytanie)

import { formatPl } from './investments.js';

const DAY_MS = 86400000;

export function isoDay(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dayRange(fromIso, toIso) {
  const out = [];
  const [y, m, d] = fromIso.split('-').map(Number);
  const cur = new Date(y, m - 1, d);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const end = new Date(ty, tm - 1, td);
  while (cur <= end) {
    out.push(isoDay(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

export function rangeStart(range, earliestIso) {
  const now = new Date();
  const back = { '1M': 1, '3M': 3, '1R': 12 }[range];
  if (!back) return earliestIso || isoDay(new Date(now.getFullYear() - 2, now.getMonth(), now.getDate()));
  const s = isoDay(new Date(now.getFullYear(), now.getMonth() - back, now.getDate()));
  return earliestIso && s < earliestIso ? earliestIso : s;
}

// Wypełnia dni bez notowań (weekendy, święta) ostatnią znaną wartością.
// Dni przed pierwszym notowaniem dostają pierwszą znaną wartość.
export function carryForward(days, map) {
  const keys = Object.keys(map).sort();
  if (!keys.length) return days.map(() => null);
  let last = map[keys[0]];
  return days.map((d) => {
    if (map[d] != null) last = map[d];
    return last;
  });
}

// ---------- NBP ----------

const nbpCache = { eur: {}, usd: {}, gold: {}, loaded: [] };

async function nbpChunk(kind, from, to) {
  const url = kind === 'gold'
    ? `https://api.nbp.pl/api/cenyzlota/${from}/${to}/?format=json`
    : `https://api.nbp.pl/api/exchangerates/rates/a/${kind}/${from}/${to}/?format=json`;
  const res = await fetch(url);
  if (res.status === 404) return; // brak notowań w tym przedziale
  if (!res.ok) throw new Error(`NBP ${kind} HTTP ${res.status}`);
  const json = await res.json();
  if (kind === 'gold') json.forEach((r) => { nbpCache.gold[r.data] = r.cena; });
  else (json.rates || []).forEach((r) => { nbpCache[kind][r.effectiveDate] = r.mid; });
}

// Pobiera historię od `fromIso` do dziś (z 10 dniami zapasu wstecz, żeby
// pierwszy dzień zakresu miał kurs, nawet gdy wypada w weekend).
export async function loadNbpHistory(fromIso, kinds = ['eur', 'usd', 'gold']) {
  const today = isoDay(new Date());
  const startD = new Date(new Date(fromIso).getTime() - 10 * DAY_MS);
  const start = isoDay(startD);
  const tasks = [];
  kinds.forEach((kind) => {
    const doneFrom = nbpCache.loaded.find((l) => l.kind === kind);
    if (doneFrom && doneFrom.from <= start && doneFrom.to === today) return;
    let a = new Date(startD);
    const end = new Date();
    while (a <= end) {
      const b = new Date(Math.min(a.getTime() + 360 * DAY_MS, end.getTime()));
      tasks.push(nbpChunk(kind, isoDay(a), isoDay(b)));
      a = new Date(b.getTime() + DAY_MS);
    }
    nbpCache.loaded = nbpCache.loaded.filter((l) => l.kind !== kind);
    nbpCache.loaded.push({ kind, from: start, to: today });
  });
  await Promise.all(tasks);
  return nbpCache;
}

// ---------- historia kursów walorów ----------

let priceHistCache = null;
let priceHistAt = 0;

export async function loadPriceHistory() {
  if (priceHistCache && Date.now() - priceHistAt < 30 * 60 * 1000) return priceHistCache;
  try {
    const res = await fetch('prices-history.json', { cache: 'no-store' });
    priceHistCache = res.ok ? await res.json() : {};
  } catch (e) {
    priceHistCache = priceHistCache || {};
  }
  priceHistAt = Date.now();
  return priceHistCache;
}

// ---------- wykres ----------

const RANGES = ['1M', '3M', '1R', 'Wszystko'];

function fmtDayShort(iso, long) {
  const [y, m, d] = iso.split('-');
  return long ? `${m}.${y}` : `${d}.${m}`;
}

export function fmtDayFull(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

// Karta z wykresem. compute(range) zwraca Promise:
//  { days, series: [{ values, color, fill?, dashed?, label }], head: html,
//    tooltip: (i) => html, below?: html, empty?: string }
export function createChartCard(container, { storageKey, defaultRange = '3M', compute, ariaLabel }) {
  let range = defaultRange;
  try { range = localStorage.getItem(storageKey) || defaultRange; } catch (e) { /* prywatny tryb */ }
  if (!RANGES.includes(range)) range = defaultRange;
  let token = 0;
  let last = null;

  container.innerHTML = `
    <div class="chart-card">
      <div class="chart-head"></div>
      <div class="seg chart-ranges" role="group" aria-label="Zakres wykresu">
        ${RANGES.map((r) => `<button type="button" data-range="${r}">${r}</button>`).join('')}
      </div>
      <div class="chart-wrap">
        <svg class="chart-svg" role="img" aria-label="${ariaLabel}"></svg>
        <div class="chart-tip hidden"></div>
        <p class="chart-msg hidden"></p>
      </div>
      <div class="chart-legend"></div>
    </div>
    <div class="chart-below"></div>`;

  const head = container.querySelector('.chart-head');
  const svg = container.querySelector('.chart-svg');
  const tip = container.querySelector('.chart-tip');
  const msg = container.querySelector('.chart-msg');
  const legend = container.querySelector('.chart-legend');
  const below = container.querySelector('.chart-below');
  const wrap = container.querySelector('.chart-wrap');

  container.querySelectorAll('[data-range]').forEach((b) => b.addEventListener('click', () => {
    range = b.dataset.range;
    try { localStorage.setItem(storageKey, range); } catch (e) { /* ignore */ }
    refresh();
  }));

  function markRange() {
    container.querySelectorAll('[data-range]').forEach((b) => b.classList.toggle('selected', b.dataset.range === range));
  }

  function showMsg(text) {
    msg.textContent = text;
    msg.classList.remove('hidden');
    svg.innerHTML = '';
    tip.classList.add('hidden');
  }

  function draw(data) {
    last = data;
    const W = Math.max(240, wrap.clientWidth || 326);
    const H = 160;
    const PT = 8;
    const PB = 20;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    const n = data.days.length;
    const all = [];
    data.series.forEach((s) => s.values.forEach((v) => { if (v != null) all.push(v); }));
    if (n < 2 || !all.length) { showMsg(data.empty || 'Za mało danych do wykresu.'); return; }
    msg.classList.add('hidden');
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    const pad = (hi - lo) * 0.08 || Math.max(1, hi * 0.01);
    lo -= pad; hi += pad;
    const x = (i) => (W * i) / (n - 1);
    const y = (v) => PT + (H - PT - PB) * (1 - (v - lo) / (hi - lo));
    const base = H - PB;

    let out = '';
    for (let g = 0; g < 4; g++) {
      const gy = PT + ((H - PT - PB) * g) / 3;
      out += `<line x1="0" x2="${W}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" class="chart-grid"/>`;
    }
    data.series.forEach((s) => {
      let d = '';
      let started = false;
      s.values.forEach((v, i) => {
        if (v == null) { started = false; return; }
        if (s.step && started) d += ` H${x(i).toFixed(1)} V${y(v).toFixed(1)}`;
        else d += `${started ? ' L' : ' M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
        started = true;
      });
      if (s.fill) {
        const first = s.values.findIndex((v) => v != null);
        out += `<path d="${d} L${W},${base} L${x(first).toFixed(1)},${base} Z" fill="${s.color}" fill-opacity="0.08" stroke="none"/>`;
      }
      out += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.dashed ? 1.5 : 2}" ${s.dashed ? 'stroke-dasharray="4 3"' : ''} stroke-linejoin="round"/>`;
    });
    const long = n > 200;
    const labels = [0, Math.floor((n - 1) / 2), n - 1];
    labels.forEach((i, k) => {
      const anchor = k === 0 ? 'start' : k === 2 ? 'end' : 'middle';
      out += `<text x="${x(i).toFixed(1)}" y="${H - 5}" text-anchor="${anchor}" class="chart-axis">${fmtDayShort(data.days[i], long)}</text>`;
    });
    out += '<line class="chart-cursor hidden" x1="0" x2="0" y1="' + PT + '" y2="' + base + '"/>';
    data.series.forEach((s, k) => { if (!s.dashed) out += `<circle class="chart-dot hidden" data-s="${k}" r="4" fill="#fff" stroke="${s.color}" stroke-width="2"/>`; });
    svg.innerHTML = out;

    legend.innerHTML = data.series.map((s) => `
      <span class="chart-key"><span class="chart-swatch${s.dashed ? ' dashed' : ''}" style="${s.dashed ? `border-top-color:${s.color}` : `background:${s.color}`}"></span>${s.label}</span>`).join('');

    const cursor = svg.querySelector('.chart-cursor');
    const dots = svg.querySelectorAll('.chart-dot');
    const pick = (clientX) => {
      const r = svg.getBoundingClientRect();
      const rel = Math.min(Math.max(0, clientX - r.left), r.width);
      const i = Math.round((rel / r.width) * (n - 1));
      const cx = x(i);
      cursor.setAttribute('x1', cx); cursor.setAttribute('x2', cx);
      cursor.classList.remove('hidden');
      dots.forEach((dot) => {
        const v = data.series[Number(dot.dataset.s)].values[i];
        if (v == null) { dot.classList.add('hidden'); return; }
        dot.setAttribute('cx', cx); dot.setAttribute('cy', y(v));
        dot.classList.remove('hidden');
      });
      tip.innerHTML = data.tooltip(i);
      tip.classList.remove('hidden');
      const tw = tip.offsetWidth || 150;
      const px = (cx / W) * r.width;
      tip.style.left = `${px > r.width / 2 ? Math.max(0, px - tw - 10) : Math.min(r.width - tw, px + 10)}px`;
    };
    const hide = () => {
      cursor.classList.add('hidden');
      dots.forEach((d) => d.classList.add('hidden'));
      tip.classList.add('hidden');
    };
    svg.onpointermove = (e) => pick(e.clientX);
    svg.onpointerdown = (e) => pick(e.clientX);
    svg.onpointerleave = hide;
  }

  async function refresh() {
    markRange();
    const my = ++token;
    head.classList.add('loading');
    let data;
    try {
      data = await compute(range);
    } catch (e) {
      console.error('Chart compute failed', e);
      if (my !== token) return;
      head.classList.remove('loading');
      showMsg('Nie udało się pobrać danych historycznych. Spróbuj odświeżyć.');
      return;
    }
    if (my !== token) return;
    head.classList.remove('loading');
    head.innerHTML = data.head || '';
    below.innerHTML = data.below || '';
    draw(data);
  }

  window.addEventListener('resize', () => { if (last && container.offsetParent) draw(last); });

  return { refresh };
}

export function signedPl(n) {
  return (n > 0 ? '+' : n < 0 ? '−' : '') + formatPl(Math.abs(n));
}
