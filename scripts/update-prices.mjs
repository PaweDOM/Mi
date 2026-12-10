// Pobiera kursy dla tickerów z prices-tickers.txt i zapisuje je do prices.json
// (aktualny kurs) oraz prices-history.json (kursy dzienne z 2 lat, do wykresu).
// Uruchamiane przez .github/workflows/prices.yml. Najpierw Yahoo Finance,
// a jeśli się nie uda — Stooq.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const priceKey = (t) => String(t).trim().toUpperCase().replace(/[.#$[\]/]/g, '_');

const tickers = [...new Set(
  readFileSync('prices-tickers.txt', 'utf8').split('\n')
    .map((l) => l.replace(/#.*/, '').trim().toUpperCase())
    .filter(Boolean)
)];

const old = existsSync('prices.json') ? JSON.parse(readFileSync('prices.json', 'utf8')) : {};
const oldHist = existsSync('prices-history.json') ? JSON.parse(readFileSync('prices-history.json', 'utf8')) : {};
const out = {};
const hist = {};
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

async function yahoo(ticker) {
  const sym = ticker.endsWith('.US') ? ticker.slice(0, -3) : ticker;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=2y`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const result = (await res.json())?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || typeof meta.regularMarketPrice !== 'number') throw new Error('brak ceny');
  let { regularMarketPrice: price, currency } = meta;
  const div = currency === 'GBp' ? 100 : 1;
  if (div !== 1) { price /= div; currency = 'GBP'; }
  const ts = result.timestamp || [];
  const closes = result.indicators?.quote?.[0]?.close || [];
  const points = [];
  ts.forEach((t, i) => {
    if (typeof closes[i] === 'number') points.push([isoDay(t * 1000), Math.round((closes[i] / div) * 10000) / 10000]);
  });
  return { price, currency: currency || null, points };
}

async function stooq(ticker) {
  let sym = ticker.toLowerCase();
  if (sym.endsWith('.wa')) sym = sym.slice(0, -3);
  else if (!sym.includes('.')) sym += '.us';
  const res = await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(sym)}&i=d`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const lines = (await res.text()).trim().split('\n').slice(1);
  const from = isoDay(Date.now() - 2 * 365 * 86400000);
  const points = lines.map((l) => l.split(','))
    .filter((c) => c.length >= 5 && c[0] >= from && parseFloat(c[4]) > 0)
    .map((c) => [c[0], parseFloat(c[4])]);
  if (!points.length) throw new Error('brak ceny');
  return { price: points[points.length - 1][1], currency: null, points }; // waluta z ustawień pozycji w aplikacji
}

for (const ticker of tickers) {
  const key = priceKey(ticker);
  try {
    let r;
    try { r = await yahoo(ticker); } catch (e) {
      console.warn(`${ticker}: Yahoo nie zadziałało (${e.message}), próbuję Stooq`);
      r = await stooq(ticker);
    }
    out[key] = { ticker, price: r.price, currency: r.currency, at: Date.now() };
    if (r.points && r.points.length) hist[key] = { ticker, currency: r.currency, points: r.points };
    else if (oldHist[key]) hist[key] = oldHist[key];
    console.log(`${ticker}: ${r.price} ${r.currency ?? ''}`);
  } catch (e) {
    console.error(`${ticker}: nie udało się pobrać (${e.message})`);
    if (old[key]) out[key] = old[key]; // zostaw ostatni znany kurs
    if (oldHist[key]) hist[key] = oldHist[key];
  }
}

writeFileSync('prices.json', JSON.stringify(out, null, 2) + '\n');
writeFileSync('prices-history.json', JSON.stringify(hist) + '\n');
