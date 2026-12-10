import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  set as dbSet,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  setPersistence,
  browserLocalPersistence,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getMessaging,
  getToken,
  onMessage,
  isSupported as isMessagingSupported,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";

import { createInvestments, formatPl } from "./investments.js";
import { createChartCard, loadNbpHistory, rangeStart, dayRange, carryForward, isoDay, fmtDayFull, signedPl } from "./charts.js";

const firebaseConfig = {
  apiKey: "AIzaSyDQqsm2QzuZykRlngOsRmr--IeTGTynZCY",
  authDomain: "payment-reminders-d9e7f.firebaseapp.com",
  databaseURL: "https://payment-reminders-d9e7f-default-rtdb.firebaseio.com",
  projectId: "payment-reminders-d9e7f",
  storageBucket: "payment-reminders-d9e7f.firebasestorage.app",
  messagingSenderId: "57500988928",
  appId: "1:57500988928:web:77894f486bcc48f66acae5",
};

// The app uses one shared household account rather than per-person accounts.
// This email is just an identifier for that one Firebase Auth user — it
// doesn't need to be a real inbox. Create it once in Firebase console →
// Authentication → Users, with whatever password you choose there.
const HOUSEHOLD_EMAIL = "household@payment-reminders.local";

// Generated in Firebase console → Project settings → Cloud Messaging →
// Web Push certificates. Needed for the browser to register for push.
const VAPID_KEY = "BJjP3hya4wKP64OupL3hzoYg2nlLIVda3UiWH8ZFhnGehkIsn6b06J61kIOJitCuREtsNpcl-PVKwjTZVd8qrZg";

const firebaseApp = initializeApp(firebaseConfig);
const db = getDatabase(firebaseApp);
const auth = getAuth(firebaseApp);
const paymentsRef = ref(db, "payments");
const paidStatusRef = ref(db, "paidStatus");
const pantryRef = ref(db, "pantry");
const trashRef = ref(db, "trash");
const shoppingRef = ref(db, "shopping");
const savingsRef = ref(db, "savings");
const fcmTokensRef = ref(db, "fcmTokens");

setPersistence(auth, browserLocalPersistence).catch((e) => {
  console.error('Failed to set auth persistence', e);
});

(function () {
  const NOTIFIED_KEY = 'payment-reminders:lastNotified';
  const TRASH_NOTIFIED_KEY = 'payment-reminders:trashLastNotified';
  const BANNER_DISMISSED_KEY = 'payment-reminders:notifBannerDismissed';

  const listEl = document.getElementById('list');
  const emptyEl = document.getElementById('empty');
  const totalEl = document.getElementById('total');
  const form = document.getElementById('form');
  const addBtn = document.getElementById('add-btn');
  const fName = document.getElementById('f-name');
  const fAmount = document.getElementById('f-amount');
  const fNotes = document.getElementById('f-notes');
  const fPerson = document.getElementById('f-person');
  const fFrequency = document.getElementById('f-frequency');
  const fLead = document.getElementById('f-lead');
  const fError = document.getElementById('f-error');
  const fSave = document.getElementById('f-save');
  const fCancel = document.getElementById('f-cancel');
  const fRecurringDayBlock = document.getElementById('f-recurring-day-block');
  const fOnceDateBlock = document.getElementById('f-once-date-block');
  const fOnceDate = document.getElementById('f-once-date');
  const banner = document.getElementById('notif-banner');
  const notifEnable = document.getElementById('notif-enable');
  const notifDismiss = document.getElementById('notif-dismiss');
  const filterChipsEl = document.getElementById('filter-chips');
  const onceElsewhereSection = document.getElementById('once-elsewhere-section');
  const onceElsewhereList = document.getElementById('once-elsewhere-list');
  const syncStatusEl = document.getElementById('sync-status');
  const loginScreen = document.getElementById('login-screen');
  const appRoot = document.getElementById('app-root');
  const loginPassword = document.getElementById('login-password');
  const loginSubmit = document.getElementById('login-submit');
  const loginError = document.getElementById('login-error');
  const logoutBtn = document.getElementById('logout-btn');

  // --- Section nav ---
  const navPayments = document.getElementById('nav-payments');
  const navShopping = document.getElementById('nav-shopping');
  const navPantry = document.getElementById('nav-pantry');
  const navTrash = document.getElementById('nav-trash');
  const navSavings = document.getElementById('nav-savings');
  const sectionPayments = document.getElementById('section-payments');
  const sectionShopping = document.getElementById('section-shopping');
  const sectionPantry = document.getElementById('section-pantry');
  const sectionTrash = document.getElementById('section-trash');
  const sectionSavings = document.getElementById('section-savings');

  // --- Shopping list (Lista zakupów) elements ---
  const shoppingCountOgolneEl = document.getElementById('shopping-count-ogolne');
  const shoppingCountComiesiecznEl = document.getElementById('shopping-count-comiesieczne');
  const shoppingTabOgolne = document.getElementById('shopping-tab-ogolne');
  const shoppingTabComiesieczne = document.getElementById('shopping-tab-comiesieczne');
  const shoppingListOgolne = document.getElementById('shopping-list-ogolne');
  const shoppingListComiesieczne = document.getElementById('shopping-list-comiesieczne');
  const shoppingInputOgolne = document.getElementById('shopping-input-ogolne');
  const shoppingInputComiesieczne = document.getElementById('shopping-input-comiesieczne');
  const shoppingAddOgolne = document.getElementById('shopping-add-ogolne');
  const shoppingAddComiesieczne = document.getElementById('shopping-add-comiesieczne');
  const shoppingTypeComiesieczne = document.getElementById('shopping-type-comiesieczne');
  const shoppingItemsOgolneUnchecked = document.getElementById('shopping-items-ogolne-unchecked');
  const shoppingItemsOgolneChecked = document.getElementById('shopping-items-ogolne-checked');
  const shoppingItemsComiesieczne = document.getElementById('shopping-items-comiesieczne');
  const shoppingEmptyOgolne = document.getElementById('shopping-empty-ogolne');
  const shoppingClearRowOgolne = document.getElementById('shopping-clear-row-ogolne');
  const shoppingClearOgolne = document.getElementById('shopping-clear-ogolne');

  // "Internetowe" — same structure as "Ogólne"
  const shoppingCountInternetoweEl = document.getElementById('shopping-count-internetowe');
  const shoppingTabInternetowe = document.getElementById('shopping-tab-internetowe');
  const shoppingListInternetowe = document.getElementById('shopping-list-internetowe');
  const shoppingInputInternetowe = document.getElementById('shopping-input-internetowe');
  const shoppingAddInternetowe = document.getElementById('shopping-add-internetowe');
  const shoppingItemsInternetoweUnchecked = document.getElementById('shopping-items-internetowe-unchecked');
  const shoppingItemsInternetoweChecked = document.getElementById('shopping-items-internetowe-checked');
  const shoppingEmptyInternetowe = document.getElementById('shopping-empty-internetowe');
  const shoppingClearRowInternetowe = document.getElementById('shopping-clear-row-internetowe');
  const shoppingClearInternetowe = document.getElementById('shopping-clear-internetowe');
  const shoppingEmptyComiesieczne = document.getElementById('shopping-empty-comiesieczne');

  // --- Pantry (Składzik) elements ---
  const pantryListEl = document.getElementById('pantry-list');
  const pantryEmptyEl = document.getElementById('pantry-empty');
  const pantryCountEl = document.getElementById('pantry-count');
  const pantryForm = document.getElementById('pantry-form');
  const pantryAddBtn = document.getElementById('pantry-add-btn');
  const pName = document.getElementById('p-name');
  const pAmount = document.getElementById('p-amount');
  const pUnit = document.getElementById('p-unit');
  const pType = document.getElementById('p-type');
  const pantryError = document.getElementById('pantry-error');
  const pantrySave = document.getElementById('pantry-save');
  const pantryCancel = document.getElementById('pantry-cancel');
  const pantryTabList = document.getElementById('pantry-tab-list');
  const pantryTabOverview = document.getElementById('pantry-tab-overview');
  const pantryListView = document.getElementById('pantry-list-view');
  const pantryOverviewView = document.getElementById('pantry-overview-view');
  const pantryOverviewList = document.getElementById('pantry-overview-list');
  const pantryOverviewEmpty = document.getElementById('pantry-overview-empty');

  // --- Trash (Wywóz śmieci) elements ---
  const trashListEl = document.getElementById('trash-list');
  const trashEmptyEl = document.getElementById('trash-empty');
  const trashNextEl = document.getElementById('trash-next');
  const trashForm = document.getElementById('trash-form');
  const trashAddBtn = document.getElementById('trash-add-btn');
  const trashDateInput = document.getElementById('trash-date');
  const trashAddDateBtn = document.getElementById('trash-add-date-btn');
  const trashDateChips = document.getElementById('trash-date-chips');
  const trashError = document.getElementById('trash-error');
  const trashSave = document.getElementById('trash-save');
  const trashCancel = document.getElementById('trash-cancel');
  const trashTypePicker = document.getElementById('trash-type-picker');
  const trashTabList = document.getElementById('trash-tab-list');
  const trashTabCalendar = document.getElementById('trash-tab-calendar');
  const trashListView = document.getElementById('trash-list-view');
  const trashCalendarView = document.getElementById('trash-calendar-view');
  const trashCalGrid = document.getElementById('trash-cal-grid');
  const trashCalMonthLabel = document.getElementById('trash-cal-month-label');
  const trashCalPrev = document.getElementById('trash-cal-prev');
  const trashCalNext = document.getElementById('trash-cal-next');
  const trashNotifBanner = document.getElementById('trash-notif-banner');
  const trashNotifEnable = document.getElementById('trash-notif-enable');
  const trashNotifDismiss = document.getElementById('trash-notif-dismiss');

  // --- Savings (Oszczędności) elements ---
  const savingsGrandTotalEl = document.getElementById('savings-grand-total');
  const savingsAddBtn = document.getElementById('savings-add-btn');
  const savingsRatesNote = document.getElementById('savings-rates-note');
  const savingsRefreshRates = document.getElementById('savings-refresh-rates');
  const savingsForm = document.getElementById('savings-form');
  const savingsKindPicker = document.getElementById('savings-kind-picker');
  const savingsMoneyFields = document.getElementById('savings-money-fields');
  const savingsMetalFields = document.getElementById('savings-metal-fields');
  const savingsGramAmountBlock = document.getElementById('savings-gram-amount-block');
  const savingsOzPickerBlock = document.getElementById('savings-oz-picker-block');
  const savingsOzPicker = document.getElementById('savings-oz-picker');
  const sCurrency = document.getElementById('s-currency');
  const sMoneyAmount = document.getElementById('s-money-amount');
  const sMetalAmount = document.getElementById('s-metal-amount');
  const savingsError = document.getElementById('savings-error');
  const savingsCancel = document.getElementById('savings-cancel');
  const savingsSave = document.getElementById('savings-save');
  const savingsSummaryEl = document.getElementById('savings-summary');
  const savingsListEl = document.getElementById('savings-list');
  const savingsEmptyEl = document.getElementById('savings-empty');

  // --- Fundusz (Skarbiec + Inwestycje) ---
  const fundGrandTotalEl = document.getElementById('fund-grand-total');
  const fundGainEl = document.getElementById('fund-gain');
  const fundTabVault = document.getElementById('fund-tab-vault');
  const fundTabInvest = document.getElementById('fund-tab-invest');
  const fundVaultPanel = document.getElementById('fund-vault');
  const fundInvestPanel = document.getElementById('fund-invest');
  const invGrandTotalEl = document.getElementById('inv-grand-total');
  const paySummaryEl = document.getElementById('pay-summary');
  const payMonthLabelEl = document.getElementById('pay-month-label');

  const PEOPLE = ['Paweł', 'Marta', 'Ogólne'];
  let activeFilter = 'All';

  const tabList = document.getElementById('tab-list');
  const tabCalendar = document.getElementById('tab-calendar');
  const listView = document.getElementById('list-view');
  const calendarView = document.getElementById('calendar-view');
  const dayPicker = document.getElementById('day-picker');
  const dayPickerSelected = document.getElementById('day-picker-selected');
  const calGrid = document.getElementById('cal-grid');
  const calMonthLabel = document.getElementById('cal-month-label');
  const calPrev = document.getElementById('cal-prev');
  const calNext = document.getElementById('cal-next');

  let payments = [];
  let paidStatus = {};
  let lastNotified = {};
  let trashLastNotified = {};
  let editingId = null;
  let selectedDay = null;
  let calCursor = new Date(); // month currently shown in the calendar view

  // --- Section nav (Płatności / Składzik / Wywóz śmieci) ---

  function showSection(name) {
    sectionPayments.classList.toggle('hidden', name !== 'payments');
    sectionShopping.classList.toggle('hidden', name !== 'shopping');
    sectionPantry.classList.toggle('hidden', name !== 'pantry');
    sectionTrash.classList.toggle('hidden', name !== 'trash');
    sectionSavings.classList.toggle('hidden', name !== 'savings');
    navPayments.classList.toggle('active', name === 'payments');
    navShopping.classList.toggle('active', name === 'shopping');
    navPantry.classList.toggle('active', name === 'pantry');
    navTrash.classList.toggle('active', name === 'trash');
    navSavings.classList.toggle('active', name === 'savings');
    if (name === 'shopping') {
      renderShoppingList('ogolne');
      renderShoppingList('internetowe');
      renderShoppingList('comiesieczne');
    }
    if (name === 'pantry') renderPantry();
    if (name === 'trash') {
      renderTrashList();
      if (!trashCalendarView.classList.contains('hidden')) renderTrashCalendar();
    }
    if (name === 'savings') {
      renderSavings();
      // Refresh rates if we don't have them yet, or they're getting old
      // (older than 6 hours) — otherwise just show what we already have.
      const stale = !ratesState.fetchedAt || (Date.now() - ratesState.fetchedAt) > 6 * 60 * 60 * 1000;
      if (stale) loadRates();
    }
  }

  navPayments.addEventListener('click', () => showSection('payments'));
  navShopping.addEventListener('click', () => showSection('shopping'));
  navPantry.addEventListener('click', () => showSection('pantry'));
  navTrash.addEventListener('click', () => showSection('trash'));
  navSavings.addEventListener('click', () => showSection('savings'));

  function monthKey(date = new Date()) {
    return `${date.getFullYear()}-${date.getMonth() + 1}`;
  }

  // Whether a payment (with its frequency and anchor month) falls due in a given year/month.
  function isDueInMonth(payment, year, month) {
    if (payment.frequency === 'once') {
      const due = parseIsoDate(payment.date);
      return due.getFullYear() === year && due.getMonth() === month;
    }
    const interval = payment.frequency || 1;
    if (interval <= 1) return true;
    const now = new Date();
    const anchor = (payment.anchorYear ?? now.getFullYear()) * 12 + (payment.anchorMonth ?? now.getMonth());
    const target = year * 12 + month;
    const diff = target - anchor;
    return diff >= 0 && diff % interval === 0;
  }

  // Finds this payment's next due date (today or later), honoring its frequency.
  function nextOccurrence(payment) {
    if (payment.frequency === 'once') {
      return parseIsoDate(payment.date);
    }
    const now = new Date();
    let year = now.getFullYear();
    let month = now.getMonth();
    const today = new Date(year, month, now.getDate());
    // Lista pokazuje bieżący miesiąc: płatność z terminem w tym miesiącu
    // zostaje przy listopadowej dacie do końca miesiąca — zapłacona jako
    // „Opłacone”, niezapłacona po terminie jako „Zaległe”. Na kolejny
    // miesiąc przechodzi dopiero 1. dnia następnego miesiąca. (Wcześniej po
    // terminie od razu przeskakiwała na następny miesiąc.)
    // Wyjątek: płatność dodana już po tegomiesięcznym terminie i niezapłacona
    // zaczyna od następnego miesiąca, żeby nie wisiała jako zaległa.
    if (isDueInMonth(payment, year, month)) {
      const dueThisMonth = new Date(year, month, payment.day);
      const paid = !!paidStatus[`${monthKey(now)}:${payment.id}`];
      const created = Number((String(payment.id).match(/^p(\d{13})/) || [])[1]) || 0;
      const addedAfterDue = created > dueThisMonth.getTime() + 86400000;
      if (dueThisMonth >= today || paid || !addedAfterDue) return dueThisMonth;
    }
    for (let i = 0; i < 36; i++) {
      if (isDueInMonth(payment, year, month)) {
        const due = new Date(year, month, payment.day);
        if (due >= today) return due;
      }
      month++;
      if (month > 11) {
        month = 0;
        year++;
      }
    }
    return null;
  }

  function daysUntilPayment(payment) {
    if (payment.frequency === 'once') {
      const due = parseIsoDate(payment.date);
      const today = dateOnly(new Date());
      return Math.round((due - today) / 86400000);
    }
    const occ = nextOccurrence(payment);
    if (!occ) return 9999;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((occ - today) / 86400000);
  }

  function occurrenceKey(payment) {
    if (payment.frequency === 'once') {
      return `${monthKey(parseIsoDate(payment.date))}:${payment.id}`;
    }
    const occ = nextOccurrence(payment);
    return occ ? `${monthKey(occ)}:${payment.id}` : `${monthKey()}:${payment.id}`;
  }

  function personTagClass(person) {
    if (person === 'Paweł') return 'tag-pawel';
    if (person === 'Marta') return 'tag-marta';
    return 'tag-ogolne';
  }

  function fmt(n) {
    return formatPl(n, 2) + '\u00a0zł';
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // --- Persistence ---
  //
  // payments and paidStatus live in Firebase Realtime Database and sync
  // live between anyone with this site open. lastNotified and the banner
  // dismissal are per-device UI bookkeeping and stay in localStorage.

  function paymentsToObj(arr) {
    const obj = {};
    arr.forEach((p) => { obj[p.id] = p; });
    return obj;
  }

  function objToArray(obj) {
    return obj ? Object.values(obj) : [];
  }

  let pantryItems = [];
  let trashDates = [];
  let shoppingItems = { ogolne: [], internetowe: [], comiesieczne: [] };
  let savingsItems = [];
  let ratesState = { eurPln: null, usdPln: null, goldPlnPerGram: null, silverPlnPerGram: null, fetchedAt: null, silverError: false };

  let firebaseReady = { payments: false, paidStatus: false, pantry: false, trash: false, shopping: false, savings: false };
  let listenersAttached = false;

  function markConnected() {
    if (firebaseReady.payments && firebaseReady.paidStatus && firebaseReady.pantry && firebaseReady.trash && firebaseReady.shopping && firebaseReady.savings) {
      syncStatusEl.textContent = 'Na żywo — zsynchronizowane z każdym, kto ma otwartą tę stronę';
      syncStatusEl.className = 'sync-note live';
    }
  }

  function attachDataListeners() {
    if (listenersAttached) return;
    listenersAttached = true;
    investments.attach();

    onValue(
      shoppingRef,
      (snapshot) => {
        const val = snapshot.val() || {};
        shoppingItems = {
          ogolne: objToArray(val.ogolne),
          internetowe: objToArray(val.internetowe),
          comiesieczne: objToArray(val.comiesieczne),
        };
        firebaseReady.shopping = true;
        markConnected();
        if (!sectionShopping.classList.contains('hidden')) {
          renderShoppingList('ogolne');
          renderShoppingList('internetowe');
          renderShoppingList('comiesieczne');
        }
      },
      (error) => {
        console.error('Firebase shopping read failed', error);
        syncStatusEl.textContent = 'Nie można połączyć się z pamięcią współdzieloną — sprawdź połączenie.';
        syncStatusEl.className = 'sync-note error';
      }
    );

    onValue(
      savingsRef,
      (snapshot) => {
        savingsItems = objToArray(snapshot.val());
        firebaseReady.savings = true;
        markConnected();
        if (!sectionSavings.classList.contains('hidden')) renderSavings();
      },
      (error) => {
        console.error('Firebase savings read failed', error);
        syncStatusEl.textContent = 'Nie można połączyć się z pamięcią współdzieloną — sprawdź połączenie.';
        syncStatusEl.className = 'sync-note error';
      }
    );

    onValue(
      pantryRef,
      (snapshot) => {
        pantryItems = objToArray(snapshot.val());
        firebaseReady.pantry = true;
        markConnected();
        if (!sectionPantry.classList.contains('hidden')) renderPantry();
      },
      (error) => {
        console.error('Firebase pantry read failed', error);
        syncStatusEl.textContent = 'Nie można połączyć się z pamięcią współdzieloną — sprawdź połączenie.';
        syncStatusEl.className = 'sync-note error';
      }
    );

    onValue(
      trashRef,
      (snapshot) => {
        trashDates = objToArray(snapshot.val());
        firebaseReady.trash = true;
        markConnected();
        renderTrashList();
        if (!trashCalendarView.classList.contains('hidden')) renderTrashCalendar();
        checkTrashNotify();
      },
      (error) => {
        console.error('Firebase trash read failed', error);
        syncStatusEl.textContent = 'Nie można połączyć się z pamięcią współdzieloną — sprawdź połączenie.';
        syncStatusEl.className = 'sync-note error';
      }
    );

    onValue(
      paymentsRef,
      (snapshot) => {
        payments = objToArray(snapshot.val());
        firebaseReady.payments = true;
        markConnected();
        render();
        if (!calendarView.classList.contains('hidden')) renderCalendar();
        checkAndNotify();
      },
      (error) => {
        console.error('Firebase payments read failed', error);
        syncStatusEl.textContent = 'Nie można połączyć się z pamięcią współdzieloną — sprawdź połączenie.';
        syncStatusEl.className = 'sync-note error';
      }
    );

    onValue(
      paidStatusRef,
      (snapshot) => {
        paidStatus = snapshot.val() || {};
        firebaseReady.paidStatus = true;
        markConnected();
        render();
        if (!calendarView.classList.contains('hidden')) renderCalendar();
      },
      (error) => {
        console.error('Firebase paidStatus read failed', error);
        syncStatusEl.textContent = 'Nie można połączyć się z pamięcią współdzieloną — sprawdź połączenie.';
        syncStatusEl.className = 'sync-note error';
      }
    );
  }

  async function savePayments() {
    try {
      await dbSet(paymentsRef, paymentsToObj(payments));
    } catch (e) {
      console.error('Failed to save payments', e);
      syncStatusEl.textContent = 'Zapis nie powiódł się — sprawdź połączenie i spróbuj ponownie.';
      syncStatusEl.className = 'sync-note error';
    }
  }

  async function savePaidStatus() {
    try {
      await dbSet(paidStatusRef, paidStatus);
    } catch (e) {
      console.error('Failed to save paid status', e);
      syncStatusEl.textContent = 'Zapis nie powiódł się — sprawdź połączenie i spróbuj ponownie.';
      syncStatusEl.className = 'sync-note error';
    }
  }

  async function savePantry() {
    try {
      await dbSet(pantryRef, paymentsToObj(pantryItems));
    } catch (e) {
      console.error('Failed to save pantry', e);
      syncStatusEl.textContent = 'Zapis nie powiódł się — sprawdź połączenie i spróbuj ponownie.';
      syncStatusEl.className = 'sync-note error';
    }
  }

  async function saveShopping() {
    try {
      await dbSet(shoppingRef, {
        ogolne: paymentsToObj(shoppingItems.ogolne),
        internetowe: paymentsToObj(shoppingItems.internetowe),
        comiesieczne: paymentsToObj(shoppingItems.comiesieczne),
      });
    } catch (e) {
      console.error('Failed to save shopping list', e);
      syncStatusEl.textContent = 'Zapis nie powiódł się — sprawdź połączenie i spróbuj ponownie.';
      syncStatusEl.className = 'sync-note error';
    }
  }

  async function saveSavings() {
    try {
      await dbSet(savingsRef, paymentsToObj(savingsItems));
    } catch (e) {
      console.error('Failed to save savings', e);
      syncStatusEl.textContent = 'Zapis nie powiódł się — sprawdź połączenie i spróbuj ponownie.';
      syncStatusEl.className = 'sync-note error';
    }
  }

  async function saveTrash() {
    try {
      await dbSet(trashRef, paymentsToObj(trashDates));
    } catch (e) {
      console.error('Failed to save trash dates', e);
      syncStatusEl.textContent = 'Zapis nie powiódł się — sprawdź połączenie i spróbuj ponownie.';
      syncStatusEl.className = 'sync-note error';
    }
  }

  function loadLocalOnly() {
    try {
      lastNotified = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '{}');
    } catch (e) {
      lastNotified = {};
    }
    try {
      trashLastNotified = JSON.parse(localStorage.getItem(TRASH_NOTIFIED_KEY) || '{}');
    } catch (e) {
      trashLastNotified = {};
    }
  }

  function saveLastNotified() {
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(lastNotified));
  }

  function saveTrashLastNotified() {
    localStorage.setItem(TRASH_NOTIFIED_KEY, JSON.stringify(trashLastNotified));
  }

  // --- Day picker (grid of 1-31 for choosing a due day) ---

  function buildDayPicker() {
    dayPicker.innerHTML = '';
    for (let d = 1; d <= 31; d++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = d;
      btn.dataset.day = d;
      btn.addEventListener('click', () => selectDay(d));
      dayPicker.appendChild(btn);
    }
  }

  function selectDay(d) {
    selectedDay = d;
    dayPickerSelected.textContent = d;
    dayPicker.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('selected', Number(btn.dataset.day) === d);
    });
  }

  // --- Filter chips (by person) ---

  function buildFilterChips() {
    filterChipsEl.innerHTML = '';
    ['All', ...PEOPLE].forEach((label) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip' + (activeFilter === label ? ' active' : '');
      chip.textContent = label === 'All' ? 'Wszystkie' : label;
      chip.addEventListener('click', () => {
        activeFilter = label;
        buildFilterChips();
        render();
        if (!calendarView.classList.contains('hidden')) renderCalendar();
      });
      filterChipsEl.appendChild(chip);
    });
  }

  function filteredPayments() {
    if (activeFilter === 'All') return payments;
    return payments.filter((p) => (p.person || 'Ogólne') === activeFilter);
  }

  // --- Tabs ---

  function showListView() {
    tabList.classList.add('active');
    tabCalendar.classList.remove('active');
    listView.classList.remove('hidden');
    calendarView.classList.add('hidden');
  }

  function showCalendarView() {
    tabCalendar.classList.add('active');
    tabList.classList.remove('active');
    calendarView.classList.remove('hidden');
    listView.classList.add('hidden');
    renderCalendar();
  }

  tabList.addEventListener('click', showListView);
  tabCalendar.addEventListener('click', showCalendarView);

  // --- Calendar month view ---

  function renderCalendar() {
    const year = calCursor.getFullYear();
    const month = calCursor.getMonth();
    calMonthLabel.textContent = calCursor.toLocaleDateString('pl-PL', {
      month: 'long',
      year: 'numeric',
    });

    calGrid.innerHTML = '';
    const dowNames = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'];
    dowNames.forEach((name) => {
      const el = document.createElement('div');
      el.className = 'cal-dow';
      el.textContent = name;
      calGrid.appendChild(el);
    });

    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;
    const key = monthKey(new Date(year, month, 1));

    for (let i = 0; i < firstDow; i++) {
      const cell = document.createElement('div');
      cell.className = 'cal-cell empty';
      calGrid.appendChild(cell);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const cell = document.createElement('div');
      cell.className = 'cal-cell';
      if (isCurrentMonth && today.getDate() === day) cell.classList.add('today');

      const dateEl = document.createElement('p');
      dateEl.className = 'cal-date';
      dateEl.textContent = day;
      cell.appendChild(dateEl);

      filteredPayments()
        .filter((p) => p.day === day && isDueInMonth(p, year, month))
        .forEach((p) => {
          const paidKey = `${key}:${p.id}`;
          const isPaid = !!paidStatus[paidKey];
          let cls = 'muted';
          if (isPaid) {
            cls = 'success';
          } else if (isCurrentMonth) {
            const d = daysUntilPayment(p);
            if (d <= 0) cls = 'danger';
            else if (d <= (p.daysBefore ?? 5)) cls = 'warning';
          }
          const pill = document.createElement('span');
          pill.className = `cal-pill ${cls}`;
          pill.textContent = p.name;
          pill.title = `${p.name} — ${fmt(p.amount)} — ${p.person || 'Ogólne'}${p.notes ? ' — ' + p.notes : ''}`;
          cell.appendChild(pill);
        });

      calGrid.appendChild(cell);
    }
  }

  calPrev.addEventListener('click', () => {
    calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() - 1, 1);
    renderCalendar();
  });

  calNext.addEventListener('click', () => {
    calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() + 1, 1);
    renderCalendar();
  });

  // --- Notifications ---

  function updateNotifBanner() {
    const dismissed = localStorage.getItem(BANNER_DISMISSED_KEY) === '1';
    const supported = 'Notification' in window;
    const show = supported && Notification.permission === 'default' && !dismissed;
    banner.classList.toggle('hidden', !show);
  }

  // Registers this browser for push notifications (works even with the
  // app fully closed, unlike the in-page checkAndNotify/checkTrashNotify
  // checks). The resulting token is stored in Firebase so the Cloud
  // Function knows where to send reminders.
  let foregroundMessagingWired = false;
  let pushActive = false; // true once this device has a working push token

  async function registerPush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    try {
      const supported = await isMessagingSupported();
      if (!supported) return;
      const registration = await navigator.serviceWorker.ready;
      const messaging = getMessaging(firebaseApp);
      const token = await getToken(messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: registration,
      });
      if (token) {
        // If this same browser previously registered a different token
        // (e.g. from an earlier deploy or a re-subscription), remove the
        // old one so it doesn't keep receiving duplicate pushes forever.
        const previousToken = localStorage.getItem('payment-reminders:fcmToken');
        if (previousToken && previousToken !== token) {
          try {
            await dbSet(ref(db, `fcmTokens/${previousToken}`), null);
          } catch (e) {
            console.error('Failed to remove stale token', e);
          }
        }
        localStorage.setItem('payment-reminders:fcmToken', token);
        await dbSet(ref(db, `fcmTokens/${token}`), { updatedAt: Date.now() });
        pushActive = true;
      }
      // FCM only auto-displays notifications when the app is backgrounded
      // or closed (handled by the service worker). When the app is open
      // in a foreground tab, we have to catch the message and show it
      // ourselves — otherwise a push sent while you're using the app
      // silently does nothing.
      if (!foregroundMessagingWired) {
        foregroundMessagingWired = true;
        onMessage(messaging, (payload) => {
          const title = (payload.notification && payload.notification.title) || 'Zarządzanie domem';
          const body = (payload.notification && payload.notification.body) || '';
          if (Notification.permission === 'granted') {
            new Notification(title, { body });
          }
        });
      }
    } catch (e) {
      console.error('Push registration failed', e);
    }
  }

  notifEnable.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    await Notification.requestPermission();
    updateNotifBanner();
    if (Notification.permission === 'granted') registerPush();
  });

  notifDismiss.addEventListener('click', () => {
    localStorage.setItem(BANNER_DISMISSED_KEY, '1');
    updateNotifBanner();
  });

  function dueLabelPl(d) {
    if (d < 0) return 'zaległa';
    if (d === 0) return 'dziś';
    if (d === 1) return 'jutro';
    return `za ${d} dni`;
  }

  function checkAndNotify() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    // Push notifications (server-side) already cover this device — firing
    // our own local notification too would duplicate it.
    if (pushActive) return;
    const todayStr = new Date().toDateString();

    // One combined notification instead of one per payment.
    const due = [];
    payments.forEach((p) => {
      const paidKey = occurrenceKey(p);
      if (paidStatus[paidKey]) return;

      const d = daysUntilPayment(p);
      const leadTime = p.daysBefore ?? 2;
      const notifKey = `${paidKey}:notified`;

      if (d <= leadTime && lastNotified[notifKey] !== todayStr) {
        due.push({ p, d, notifKey });
      }
    });

    if (due.length === 0) return;
    due.sort((a, b) => a.d - b.d);
    const title = due.length === 1 ? 'Nadchodząca płatność' : `Nadchodzące płatności (${due.length})`;
    const body = due.map(({ p, d }) => `${p.name} — ${fmt(p.amount)} (${dueLabelPl(d)})`).join('\n');
    new Notification(title, { body });
    due.forEach(({ notifKey }) => {
      lastNotified[notifKey] = todayStr;
    });
    saveLastNotified();
  }

  // --- Status / rendering ---

  function statusFor(payment) {
    const key = occurrenceKey(payment);
    if (paidStatus[key]) return { label: 'Opłacone', cls: 'success' };
    const d = daysUntilPayment(payment);
    if (d <= 0) return { label: d === 0 ? 'Termin dziś' : 'Zaległe', cls: 'danger' };
    if (d <= (payment.daysBefore ?? 5)) return { label: `Termin za ${d} ${d === 1 ? 'dzień' : 'dni'}`, cls: 'warning' };
    return { label: `Termin za ${d} dni`, cls: 'muted' };
  }

  function render() {
    listEl.innerHTML = '';
    const now = new Date();
    const visible = filteredPayments().filter((p) => {
      if (p.frequency !== 'once') return true;
      return isDueInMonth(p, now.getFullYear(), now.getMonth());
    });
    emptyEl.classList.toggle('hidden', visible.length !== 0);

    let total = 0;
    // Unpaid first (by nearest due date), paid ones sink to the bottom. Once
    // the cycle rolls over (next occurrence's key isn't marked paid), the
    // payment is "unpaid" again and returns to the active part of the list.
    const isPaidNow = (p) => !!paidStatus[occurrenceKey(p)];
    const sorted = [...visible].sort((a, b) => {
      const pa = isPaidNow(a);
      const pb = isPaidNow(b);
      if (pa !== pb) return pa ? 1 : -1;
      return daysUntilPayment(a) - daysUntilPayment(b);
    });

    sorted.forEach((p) => {
      total += Number(p.amount);
      const st = statusFor(p);
      const isPaid = st.cls === 'success';
      const person = p.person || 'Ogólne';
      const freqLabel = p.frequency === 'once'
        ? 'jednorazowo'
        : ((p.frequency || 1) > 1 ? `co ${p.frequency} miesiące` : 'co miesiąc');
      const dueLabel = p.frequency === 'once'
        ? parseIsoDate(p.date).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })
        : `dzień ${p.day}`;

      const occ = nextOccurrence(p);
      const dateTxt = occ
        ? occ.toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' })
        : '—';
      const row = document.createElement('div');
      row.className = 'payment-row status-' + st.cls;
      row.title = dueLabel;
      row.innerHTML = `
        <div class="pay-grid">
          <p class="pay-date num">${dateTxt}</p>
          <div class="pay-main">
            <p class="payment-name">${escapeHtml(p.name)}</p>
            ${p.notes ? `<p class="payment-notes">${escapeHtml(p.notes)}</p>` : ''}
            <p class="payment-detail"><span class="person-tag ${personTagClass(person)}">${escapeHtml(person)}</span>, ${freqLabel}</p>
            <span class="badge ${st.cls}">${st.label}</span>
          </div>
          <p class="pay-amount num">${fmt(p.amount)}</p>
        </div>
        <div class="payment-actions">
          <div class="action-btns">
            <button class="edit-btn" data-id="${p.id}">Edytuj</button>
            <button class="del-btn" data-id="${p.id}">Usuń</button>
          </div>
          <button class="pay-btn${isPaid ? '' : ' primary'}" data-id="${p.id}">${isPaid ? 'Cofnij zapłatę' : 'Zapłacone'}</button>
        </div>
      `;
      listEl.appendChild(row);
    });

    // Total reflects only payments due this calendar month (bi-monthly bills
    // not due this month, and one-time payments outside their due month,
    // aren't counted toward "this month's total").
    total = visible.reduce((sum, p) => {
      return isDueInMonth(p, now.getFullYear(), now.getMonth()) ? sum + Number(p.amount) : sum;
    }, 0);
    totalEl.textContent = fmt(total);
    renderPaySummary(visible, total);

    listEl.querySelectorAll('.pay-btn').forEach((btn) => btn.addEventListener('click', () => togglePaid(btn.dataset.id)));
    listEl.querySelectorAll('.del-btn').forEach((btn) => btn.addEventListener('click', () => deletePayment(btn.dataset.id)));
    listEl.querySelectorAll('.edit-btn').forEach((btn) => btn.addEventListener('click', () => editPayment(btn.dataset.id)));

    // One-time payments not due this month are hidden from the main list
    // (by design), but still need to be reachable to edit or delete —
    // e.g. a test entry, or a bill scheduled a few months out.
    const elsewhere = filteredPayments().filter(
      (p) => p.frequency === 'once' && !isDueInMonth(p, now.getFullYear(), now.getMonth())
    );
    onceElsewhereSection.classList.toggle('hidden', elsewhere.length === 0);
    onceElsewhereList.innerHTML = '';

    const elsewhereSorted = [...elsewhere].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    elsewhereSorted.forEach((p) => {
      const person = p.person || 'Ogólne';
      const dateLabel = p.date
        ? parseIsoDate(p.date).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })
        : '';
      const row = document.createElement('div');
      row.className = 'payment-row';
      row.style.opacity = '0.75';
      row.innerHTML = `
        <div class="payment-top">
          <div>
            <p class="payment-name">${escapeHtml(p.name)}</p>
            <p class="payment-detail">${fmt(p.amount)} · ${dateLabel} · jednorazowo</p>
            ${p.notes ? `<p class="payment-notes">${escapeHtml(p.notes)}</p>` : ''}
            <span class="person-tag ${personTagClass(person)}">${escapeHtml(person)}</span>
          </div>
        </div>
        <div class="payment-actions">
          <div class="action-btns">
            <button class="edit-btn" data-id="${p.id}">Edytuj</button>
            <button class="del-btn" data-id="${p.id}">Usuń</button>
          </div>
        </div>
      `;
      onceElsewhereList.appendChild(row);
    });

    onceElsewhereList.querySelectorAll('.del-btn').forEach((btn) => btn.addEventListener('click', () => deletePayment(btn.dataset.id)));
    onceElsewhereList.querySelectorAll('.edit-btn').forEach((btn) => btn.addEventListener('click', () => editPayment(btn.dataset.id)));
  }

  // Linie podsumowania pod nagłówkiem Płatności (jak na wyciągu bankowym).
  function renderPaySummary(visible, total) {
    const now = new Date();
    const thisMonth = monthKey(now);
    let paid = 0;
    let overdue = 0;
    visible.forEach((p) => {
      if (!isDueInMonth(p, now.getFullYear(), now.getMonth())) return;
      if (paidStatus[`${thisMonth}:${p.id}`]) paid += Number(p.amount);
      else if (statusFor(p).cls === 'danger') overdue += Number(p.amount);
    });
    payMonthLabelEl.textContent = 'Suma, ' + now.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
    const line = (label, value, cls = '') => `
      <div class="summary-line"><span>${label}</span><span class="leader"></span><span class="num ${cls}">${fmt(value)}</span></div>`;
    paySummaryEl.innerHTML = line('Do zapłaty', Math.max(0, total - paid))
      + line('Zapłacono', paid, 'pos')
      + (overdue > 0 ? line('Po terminie lub dziś', overdue, 'neg') : '');
  }

  function togglePaid(id) {
    const payment = payments.find((p) => p.id === id);
    if (!payment) return;
    const key = occurrenceKey(payment);
    paidStatus[key] = !paidStatus[key];
    savePaidStatus();
    render();
    if (!calendarView.classList.contains('hidden')) renderCalendar();
  }

  function deletePayment(id) {
    payments = payments.filter((p) => p.id !== id);
    savePayments();
    render();
    if (!calendarView.classList.contains('hidden')) renderCalendar();
  }

  function toggleFrequencyBlocks() {
    const isOnce = fFrequency.value === 'once';
    fRecurringDayBlock.classList.toggle('hidden', isOnce);
    fOnceDateBlock.classList.toggle('hidden', !isOnce);
  }

  fFrequency.addEventListener('change', toggleFrequencyBlocks);

  function editPayment(id) {
    const p = payments.find((x) => x.id === id);
    if (!p) return;
    editingId = id;
    fName.value = p.name;
    fAmount.value = p.amount;
    fNotes.value = p.notes || '';
    fPerson.value = p.person || 'Ogólne';
    fFrequency.value = p.frequency === 'once' ? 'once' : String(p.frequency || 1);
    if (p.frequency === 'once') {
      fOnceDate.value = p.date || '';
    } else {
      selectDay(p.day);
    }
    toggleFrequencyBlocks();
    fLead.value = p.daysBefore ?? 2;
    fError.classList.add('hidden');
    form.classList.remove('hidden');
    fSave.textContent = 'Zapisz zmiany';
    fName.focus();
  }

  function resetForm() {
    editingId = null;
    fName.value = '';
    fAmount.value = '';
    fNotes.value = '';
    fPerson.value = 'Ogólne';
    fFrequency.value = '1';
    selectedDay = null;
    dayPickerSelected.textContent = 'brak';
    dayPicker.querySelectorAll('button').forEach((btn) => btn.classList.remove('selected'));
    fOnceDate.value = '';
    toggleFrequencyBlocks();
    fLead.value = '2';
    fError.classList.add('hidden');
    fSave.textContent = 'Zapisz';
  }

  addBtn.addEventListener('click', () => {
    const willShow = form.classList.contains('hidden');
    if (willShow) resetForm();
    form.classList.toggle('hidden');
    if (willShow) fName.focus();
  });

  fCancel.addEventListener('click', () => {
    form.classList.add('hidden');
    resetForm();
  });

  fSave.addEventListener('click', () => {
    const name = fName.value.trim();
    const amount = parseFloat(fAmount.value);
    const notes = fNotes.value.trim();
    const lead = parseInt(fLead.value || '2', 10);
    const person = fPerson.value;
    const isOnce = fFrequency.value === 'once';
    const frequency = isOnce ? 'once' : (parseInt(fFrequency.value, 10) || 1);
    const day = isOnce ? (fOnceDate.value ? parseIsoDate(fOnceDate.value).getDate() : null) : selectedDay;

    if (!name || isNaN(amount) || amount < 0) {
      fError.textContent = 'Podaj nazwę i prawidłową kwotę.';
      fError.classList.remove('hidden');
      return;
    }
    if (isOnce && !fOnceDate.value) {
      fError.textContent = 'Wybierz datę płatności.';
      fError.classList.remove('hidden');
      return;
    }
    if (!isOnce && !day) {
      fError.textContent = 'Wybierz dzień płatności na kalendarzu powyżej.';
      fError.classList.remove('hidden');
      return;
    }
    fError.classList.add('hidden');

    if (editingId) {
      payments = payments.map((p) => {
        if (p.id !== editingId) return p;
        const next = { ...p, name, amount, day, daysBefore: lead, person, frequency, notes };
        if (isOnce) {
          next.date = fOnceDate.value;
        } else {
          delete next.date;
          // If the frequency changed on an existing bill, re-anchor to the
          // current month so "every 2 months" starts counting from now.
          if ((p.frequency || 1) !== frequency) {
            const now = new Date();
            next.anchorYear = now.getFullYear();
            next.anchorMonth = now.getMonth();
          }
        }
        return next;
      });
    } else {
      const now = new Date();
      const newPayment = {
        id: 'p' + Date.now() + Math.random().toString(36).slice(2, 7),
        name,
        amount,
        day,
        daysBefore: isNaN(lead) ? 2 : lead,
        person,
        frequency,
        notes,
      };
      if (isOnce) {
        newPayment.date = fOnceDate.value;
      } else {
        newPayment.anchorYear = now.getFullYear();
        newPayment.anchorMonth = now.getMonth();
      }
      payments.push(newPayment);
    }

    form.classList.add('hidden');
    resetForm();
    savePayments();
    render();
    if (!calendarView.classList.contains('hidden')) renderCalendar();
    checkAndNotify();
  });

  // Re-check for due reminders whenever the tab regains focus,
  // so it stays reasonably fresh without needing a server.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      render();
      checkAndNotify();
      if (!sectionPantry.classList.contains('hidden')) renderPantry();
      if (!sectionTrash.classList.contains('hidden')) {
        renderTrashList();
        if (!trashCalendarView.classList.contains('hidden')) renderTrashCalendar();
      }
      checkTrashNotify();
    }
  });

  // ============================= LISTA ZAKUPÓW (Shopping) =============================

  const SHOPPING_LISTS = {
    ogolne: {
      itemsUnchecked: shoppingItemsOgolneUnchecked,
      itemsChecked: shoppingItemsOgolneChecked,
      empty: shoppingEmptyOgolne,
      input: shoppingInputOgolne,
      addBtn: shoppingAddOgolne,
      clearRow: shoppingClearRowOgolne,
      clearBtn: shoppingClearOgolne,
    },
    internetowe: {
      itemsUnchecked: shoppingItemsInternetoweUnchecked,
      itemsChecked: shoppingItemsInternetoweChecked,
      empty: shoppingEmptyInternetowe,
      input: shoppingInputInternetowe,
      addBtn: shoppingAddInternetowe,
      clearRow: shoppingClearRowInternetowe,
      clearBtn: shoppingClearInternetowe,
    },
    comiesieczne: {
      items: shoppingItemsComiesieczne,
      empty: shoppingEmptyComiesieczne,
      input: shoppingInputComiesieczne,
      addBtn: shoppingAddComiesieczne,
    },
  };

  const SHOPPING_TYPE_LABELS = {
    dom: 'Dom',
    kaziczek: 'Kaziczek',
    rosa: 'Rosa',
    inne: 'Inne',
  };
  const SHOPPING_TYPE_ORDER = ['dom', 'kaziczek', 'rosa', 'inne'];

  // Nowe pozycje trafiają na górę listy: dostają numer mniejszy od
  // najmniejszego (może być ujemny — sortowanie działa tak samo).
  function nextShoppingOrder(listName) {
    const items = shoppingItems[listName] || [];
    if (items.length === 0) return 0;
    return Math.min(...items.map((i) => i.order ?? 0)) - 1;
  }

  // For "comiesieczne" the group is its type; for "ogolne" it's simply
  // checked vs unchecked (so checked items sink to the bottom and stay
  // reorderable only among themselves, same for unchecked).
  function shoppingGroupKey(listName, item) {
    if (listName === 'comiesieczne') return item.type || 'inne';
    return item.checked ? 'checked' : 'unchecked';
  }

  function renderChecklistRow(item, listName, withDragHandle) {
    const row = document.createElement('div');
    row.className = 'checklist-item' + (item.checked ? ' checked' : '');
    row.dataset.id = item.id;
    row.dataset.groupkey = shoppingGroupKey(listName, item);
    row.innerHTML = `
      ${withDragHandle ? '<span class="drag-handle" title="Przeciągnij, aby zmienić kolejność">⠿</span>' : ''}
      <input type="checkbox" ${item.checked ? 'checked' : ''} data-id="${item.id}" />
      <span class="checklist-item-text">${escapeHtml(item.text)}</span>
      <div class="move-btns">
        <button class="move-btn move-up-btn" data-id="${item.id}" title="Przenieś w górę">▲</button>
        <button class="move-btn move-down-btn" data-id="${item.id}" title="Przenieś w dół">▼</button>
      </div>
      <button class="del-btn-small" data-id="${item.id}">Usuń</button>
    `;
    return row;
  }

  function wireChecklistRow(row, listName) {
    row.querySelector('input[type="checkbox"]').addEventListener('change', (e) =>
      toggleShoppingItem(listName, e.target.dataset.id)
    );
    row.querySelector('.del-btn-small').addEventListener('click', (e) =>
      deleteShoppingItem(listName, e.target.dataset.id)
    );
    row.querySelector('.move-up-btn').addEventListener('click', (e) =>
      moveShoppingItem(listName, e.target.dataset.id, -1)
    );
    row.querySelector('.move-down-btn').addEventListener('click', (e) =>
      moveShoppingItem(listName, e.target.dataset.id, 1)
    );
  }

  function renderShoppingList(listName) {
    const refs = SHOPPING_LISTS[listName];
    const items = shoppingItems[listName] || [];
    refs.empty.classList.toggle('hidden', items.length !== 0);

    const uncheckedOgolne = shoppingItems.ogolne.filter((i) => !i.checked).length;
    const uncheckedInternetowe = shoppingItems.internetowe.filter((i) => !i.checked).length;
    const uncheckedComiesieczne = shoppingItems.comiesieczne.filter((i) => !i.checked).length;
    shoppingCountOgolneEl.textContent = String(uncheckedOgolne);
    shoppingCountInternetoweEl.textContent = String(uncheckedInternetowe);
    shoppingCountComiesiecznEl.textContent = String(uncheckedComiesieczne);

    // "Usuń odznaczone" is only offered when something is actually checked
    // (and never for "Co miesięczne").
    if (refs.clearRow) {
      const checkedCount = items.filter((i) => i.checked).length;
      refs.clearRow.classList.toggle('hidden', checkedCount === 0);
      refs.clearBtn.textContent = `Usuń odznaczone (${checkedCount})`;
    }

    if (listName === 'comiesieczne') {
      refs.items.innerHTML = '';
      // Grouped presentation by type, per the "selecting type" flow.
      const byType = {};
      items.forEach((item) => {
        const type = item.type && SHOPPING_TYPE_LABELS[item.type] ? item.type : 'inne';
        if (!byType[type]) byType[type] = [];
        byType[type].push(item);
      });

      const typesPresent = SHOPPING_TYPE_ORDER.filter((t) => byType[t] && byType[t].length > 0);
      typesPresent.forEach((type) => {
        const heading = document.createElement('p');
        heading.className = 'checklist-group-heading';
        heading.textContent = SHOPPING_TYPE_LABELS[type];
        refs.items.appendChild(heading);

        const groupSorted = [...byType[type]].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        groupSorted.forEach((item) => {
          const row = renderChecklistRow(item, listName, false);
          wireChecklistRow(row, listName);
          refs.items.appendChild(row);
        });
      });
    } else {
      // Unchecked and checked items live in two entirely separate
      // containers — not just a visual grouping, but two independent
      // drag zones, so an item can never be dragged from one into the
      // other (uncheck it first if you want that).
      refs.itemsUnchecked.innerHTML = '';
      refs.itemsChecked.innerHTML = '';

      const unchecked = items.filter((i) => !i.checked).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const checked = items.filter((i) => i.checked).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

      unchecked.forEach((item) => {
        const row = renderChecklistRow(item, listName, true);
        wireChecklistRow(row, listName);
        refs.itemsUnchecked.appendChild(row);
      });
      checked.forEach((item) => {
        const row = renderChecklistRow(item, listName, true);
        wireChecklistRow(row, listName);
        refs.itemsChecked.appendChild(row);
      });
    }
  }

  function addShoppingItem(listName) {
    const refs = SHOPPING_LISTS[listName];
    const text = refs.input.value.trim();
    if (!text) return;
    const newItem = {
      id: 's' + Date.now() + Math.random().toString(36).slice(2, 7),
      text,
      checked: false,
      order: nextShoppingOrder(listName),
    };
    if (listName === 'comiesieczne') {
      newItem.type = shoppingTypeComiesieczne.value;
    }
    shoppingItems[listName].push(newItem);
    refs.input.value = '';
    renderShoppingList(listName);
    saveShopping();
    // Keep the cursor in the field so the phone keyboard stays open until
    // the user closes it themselves.
    refs.input.focus();
  }

  function clearCheckedShopping(listName) {
    const checkedCount = shoppingItems[listName].filter((i) => i.checked).length;
    if (checkedCount === 0) return;
    if (!window.confirm(`Usunąć odznaczone pozycje (${checkedCount})?`)) return;
    shoppingItems[listName] = shoppingItems[listName].filter((i) => !i.checked);
    renderShoppingList(listName);
    saveShopping();
  }

  function toggleShoppingItem(listName, id) {
    shoppingItems[listName] = shoppingItems[listName].map((i) =>
      i.id === id ? { ...i, checked: !i.checked } : i
    );
    renderShoppingList(listName);
    saveShopping();
  }

  function deleteShoppingItem(listName, id) {
    shoppingItems[listName] = shoppingItems[listName].filter((i) => i.id !== id);
    renderShoppingList(listName);
    saveShopping();
  }

  // Moves an item up/down within its own group — the type group for
  // "comiesieczne", or the checked/unchecked group for "ogolne" (so a
  // checked item can't be moved back above the unchecked ones this way).
  function moveShoppingItem(listName, id, direction) {
    const items = shoppingItems[listName];
    const item = items.find((i) => i.id === id);
    if (!item) return;

    const key = shoppingGroupKey(listName, item);
    const siblings = items
      .filter((i) => shoppingGroupKey(listName, i) === key)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const idx = siblings.findIndex((i) => i.id === id);
    const swapIdx = idx + direction;
    if (swapIdx < 0 || swapIdx >= siblings.length) return;

    const a = siblings[idx];
    const b = siblings[swapIdx];
    const aOrder = a.order ?? 0;
    const bOrder = b.order ?? 0;

    shoppingItems[listName] = items.map((i) => {
      if (i.id === a.id) return { ...i, order: bOrder };
      if (i.id === b.id) return { ...i, order: aOrder };
      return i;
    });

    renderShoppingList(listName);
    saveShopping();
  }

  // --- Drag-and-drop reordering (SortableJS, mouse + touch) ---
  // Each container (unchecked / checked) is its own independent Sortable
  // instance, so an item can never be dragged from one into the other —
  // uncheck it first if you want it to move between the two lists.

  function commitChecklistOrder(container, listName) {
    const rows = [...container.querySelectorAll('.checklist-item')];
    const updates = {};
    rows.forEach((row, index) => {
      updates[row.dataset.id] = index;
    });
    shoppingItems[listName] = shoppingItems[listName].map((i) =>
      updates[i.id] !== undefined ? { ...i, order: updates[i.id] } : i
    );
    saveShopping();
  }

  function makeSortable(container, listName) {
    Sortable.create(container, {
      handle: '.drag-handle',
      animation: 150,
      forceFallback: true,
      fallbackTolerance: 3,
      delay: 150,
      delayOnTouchOnly: true,
      onEnd: () => commitChecklistOrder(container, listName),
    });
  }

  if (typeof Sortable !== 'undefined') {
    ['ogolne', 'internetowe'].forEach((listName) => {
      makeSortable(SHOPPING_LISTS[listName].itemsUnchecked, listName);
      makeSortable(SHOPPING_LISTS[listName].itemsChecked, listName);
    });
  } else {
    console.error('SortableJS failed to load — drag reordering unavailable, ▲/▼ buttons still work.');
  }

  // Add buttons + Enter key. The mousedown handler stops the button from
  // stealing focus from the text field (which is what closes the phone
  // keyboard after every added item); addShoppingItem also re-focuses it.
  Object.keys(SHOPPING_LISTS).forEach((listName) => {
    const refs = SHOPPING_LISTS[listName];
    refs.addBtn.addEventListener('mousedown', (e) => e.preventDefault());
    refs.addBtn.addEventListener('click', () => addShoppingItem(listName));
    refs.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addShoppingItem(listName);
    });
    if (refs.clearBtn) {
      refs.clearBtn.addEventListener('click', () => clearCheckedShopping(listName));
    }
  });

  const SHOPPING_TABS = {
    ogolne: { tab: shoppingTabOgolne, panel: shoppingListOgolne },
    internetowe: { tab: shoppingTabInternetowe, panel: shoppingListInternetowe },
    comiesieczne: { tab: shoppingTabComiesieczne, panel: shoppingListComiesieczne },
  };

  function showShoppingTab(name) {
    Object.keys(SHOPPING_TABS).forEach((key) => {
      SHOPPING_TABS[key].tab.classList.toggle('active', key === name);
      SHOPPING_TABS[key].panel.classList.toggle('hidden', key !== name);
    });
  }

  Object.keys(SHOPPING_TABS).forEach((key) => {
    SHOPPING_TABS[key].tab.addEventListener('click', () => showShoppingTab(key));
  });

  // ============================= SKŁADZIK (Pantry) =============================

  let editingPantryId = null;

  const PANTRY_TYPE_LABELS = {
    puszka: 'puszka/ki',
    maka: 'mąka/ki',
    makaron: 'makaron/ny',
    butelka: 'butelka/ki',
    sloik: 'słoik/ki',
    paczka: 'paczka/ki',
  };

  function pantryKey(name, unit) {
    return `${name.trim().toLowerCase()}|${(unit || '').trim().toLowerCase()}`;
  }

  function renderPantry() {
    pantryListEl.innerHTML = '';
    pantryCountEl.textContent = String(pantryItems.length);
    pantryEmptyEl.classList.toggle('hidden', pantryItems.length !== 0);

    const sorted = [...pantryItems].sort((a, b) => a.name.localeCompare(b.name, 'pl'));

    sorted.forEach((item) => {
      const typeLabel = PANTRY_TYPE_LABELS[item.type] || item.type || '';
      const row = document.createElement('div');
      row.className = 'payment-row';
      row.innerHTML = `
        <div class="payment-top">
          <div>
            <p class="payment-name">${escapeHtml(item.name)}</p>
            <p class="payment-detail">${item.amount}${item.unit ? ' ' + escapeHtml(item.unit) : ''}</p>
            ${typeLabel ? `<span class="pantry-type-badge">${escapeHtml(typeLabel)}</span>` : ''}
          </div>
        </div>
        <div class="payment-actions">
          <div class="action-btns">
            <button class="pantry-edit-btn" data-id="${item.id}">Edytuj</button>
            <button class="pantry-del-btn" data-id="${item.id}">Usuń</button>
          </div>
        </div>
      `;
      pantryListEl.appendChild(row);
    });

    pantryListEl.querySelectorAll('.pantry-edit-btn').forEach((btn) =>
      btn.addEventListener('click', () => editPantryItem(btn.dataset.id))
    );
    pantryListEl.querySelectorAll('.pantry-del-btn').forEach((btn) =>
      btn.addEventListener('click', () => deletePantryItem(btn.dataset.id))
    );

    renderPantryOverview();
  }

  function renderPantryOverview() {
    pantryOverviewList.innerHTML = '';

    // Group first by type category, then by matching name+unit within each type.
    const byType = {};
    pantryItems.forEach((item) => {
      const type = item.type || 'inne';
      if (!byType[type]) byType[type] = {};
      const key = pantryKey(item.name, item.unit);
      if (!byType[type][key]) byType[type][key] = { name: item.name, unit: item.unit, total: 0, count: 0 };
      byType[type][key].total += Number(item.amount) || 0;
      byType[type][key].count += 1;
    });

    const typeKeys = Object.keys(byType).sort((a, b) => {
      const la = PANTRY_TYPE_LABELS[a] || a;
      const lb = PANTRY_TYPE_LABELS[b] || b;
      return la.localeCompare(lb, 'pl');
    });

    pantryOverviewEmpty.classList.toggle('hidden', typeKeys.length !== 0);

    typeKeys.forEach((type) => {
      const heading = document.createElement('p');
      heading.className = 'pantry-group-heading';
      heading.textContent = PANTRY_TYPE_LABELS[type] || type;
      pantryOverviewList.appendChild(heading);

      const groupList = Object.values(byType[type]).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
      groupList.forEach((g) => {
        const row = document.createElement('div');
        row.className = 'payment-row';
        row.innerHTML = `
          <div class="payment-top">
            <div>
              <p class="payment-name">${escapeHtml(g.name)}</p>
              <p class="payment-detail">Razem: ${g.total}${g.unit ? ' ' + escapeHtml(g.unit) : ''} · ${g.count} ${g.count === 1 ? 'wpis' : 'wpisy'}</p>
            </div>
          </div>
        `;
        pantryOverviewList.appendChild(row);
      });
    });
  }

  function editPantryItem(id) {
    const item = pantryItems.find((x) => x.id === id);
    if (!item) return;
    editingPantryId = id;
    pName.value = item.name;
    pAmount.value = item.amount;
    pUnit.value = item.unit || '';
    pType.value = item.type || 'puszka';
    pantryError.classList.add('hidden');
    pantryForm.classList.remove('hidden');
    pantrySave.textContent = 'Zapisz zmiany';
    pName.focus();
  }

  function resetPantryForm() {
    editingPantryId = null;
    pName.value = '';
    pAmount.value = '';
    pUnit.value = '';
    pType.value = 'puszka';
    pantryError.classList.add('hidden');
    pantrySave.textContent = 'Zapisz';
  }

  function deletePantryItem(id) {
    pantryItems = pantryItems.filter((p) => p.id !== id);
    renderPantry();
    savePantry();
  }

  pantryAddBtn.addEventListener('click', () => {
    const willShow = pantryForm.classList.contains('hidden');
    if (willShow) resetPantryForm();
    pantryForm.classList.toggle('hidden');
    if (willShow) pName.focus();
  });

  pantryCancel.addEventListener('click', () => {
    pantryForm.classList.add('hidden');
    resetPantryForm();
  });

  pantrySave.addEventListener('click', () => {
    const name = pName.value.trim();
    const amount = parseFloat(pAmount.value);
    const unit = pUnit.value.trim();
    const type = pType.value;

    if (!name || isNaN(amount) || amount < 0) {
      pantryError.textContent = 'Podaj nazwę produktu i prawidłową ilość.';
      pantryError.classList.remove('hidden');
      return;
    }
    pantryError.classList.add('hidden');

    if (editingPantryId) {
      pantryItems = pantryItems.map((p) => (p.id === editingPantryId ? { ...p, name, amount, unit, type } : p));
    } else {
      pantryItems.push({
        id: 'i' + Date.now() + Math.random().toString(36).slice(2, 7),
        name,
        amount,
        unit,
        type,
      });
    }

    pantryForm.classList.add('hidden');
    resetPantryForm();
    renderPantry();
    savePantry();
  });

  pantryTabList.addEventListener('click', () => {
    pantryTabList.classList.add('active');
    pantryTabOverview.classList.remove('active');
    pantryListView.classList.remove('hidden');
    pantryOverviewView.classList.add('hidden');
  });

  pantryTabOverview.addEventListener('click', () => {
    pantryTabOverview.classList.add('active');
    pantryTabList.classList.remove('active');
    pantryOverviewView.classList.remove('hidden');
    pantryListView.classList.add('hidden');
    renderPantryOverview();
  });

  // ============================= WYWÓZ ŚMIECI (Trash) =============================

  const TRASH_TYPES = {
    bio: { label: 'BIO', cls: 'bio' },
    zmieszane: { label: 'Zmieszane', cls: 'zmieszane' },
    segregowane: { label: 'Segregowane', cls: 'segregowane' },
  };

  let editingTrashId = null;
  let selectedTrashType = null;
  let trashCalCursor = new Date();

  function dateOnly(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function parseIsoDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function daysUntilDate(iso) {
    const today = dateOnly(new Date());
    const target = parseIsoDate(iso);
    return Math.round((target - today) / 86400000);
  }

  function buildTrashTypePicker() {
    trashTypePicker.querySelectorAll('.trash-type-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTrashType = btn.dataset.type;
        trashTypePicker.querySelectorAll('.trash-type-btn').forEach((b) =>
          b.classList.toggle('selected', b.dataset.type === selectedTrashType)
        );
      });
    });
  }

  function upcomingTrashDates() {
    return trashDates.filter((t) => daysUntilDate(t.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  }

  function renderTrashList() {
    trashListEl.innerHTML = '';
    const upcoming = upcomingTrashDates();
    trashEmptyEl.classList.toggle('hidden', trashDates.length !== 0);

    if (upcoming.length > 0) {
      const next = upcoming[0];
      const d = daysUntilDate(next.date);
      const label = d === 0 ? 'dziś' : d === 1 ? 'jutro' : `za ${d} dni`;
      trashNextEl.textContent = `${TRASH_TYPES[next.type]?.label || next.type} — ${label}`;
    } else {
      trashNextEl.textContent = '—';
    }

    const allSorted = [...trashDates].sort((a, b) => a.date.localeCompare(b.date));

    allSorted.forEach((t) => {
      const d = daysUntilDate(t.date);
      const isPast = d < 0;
      const dateObj = parseIsoDate(t.date);
      const dateLabel = dateObj.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
      const typeInfo = TRASH_TYPES[t.type] || { label: t.type, cls: '' };

      const row = document.createElement('div');
      row.className = 'payment-row';
      row.style.opacity = isPast ? '0.5' : '1';
      row.innerHTML = `
        <div class="payment-top">
          <div>
            <p class="payment-name">${dateLabel}</p>
            <span class="trash-badge ${typeInfo.cls}">${typeInfo.label}</span>
          </div>
        </div>
        <div class="payment-actions">
          <div class="action-btns">
            <button class="trash-edit-btn" data-id="${t.id}">Edytuj</button>
            <button class="trash-del-btn" data-id="${t.id}">Usuń</button>
          </div>
        </div>
      `;
      trashListEl.appendChild(row);
    });

    trashListEl.querySelectorAll('.trash-edit-btn').forEach((btn) =>
      btn.addEventListener('click', () => editTrashDate(btn.dataset.id))
    );
    trashListEl.querySelectorAll('.trash-del-btn').forEach((btn) =>
      btn.addEventListener('click', () => deleteTrashDate(btn.dataset.id))
    );
  }

  function renderTrashCalendar() {
    const year = trashCalCursor.getFullYear();
    const month = trashCalCursor.getMonth();
    trashCalMonthLabel.textContent = trashCalCursor.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });

    trashCalGrid.innerHTML = '';
    const dowNames = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'];
    dowNames.forEach((name) => {
      const el = document.createElement('div');
      el.className = 'cal-dow';
      el.textContent = name;
      trashCalGrid.appendChild(el);
    });

    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

    for (let i = 0; i < firstDow; i++) {
      const cell = document.createElement('div');
      cell.className = 'cal-cell empty';
      trashCalGrid.appendChild(cell);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const cell = document.createElement('div');
      cell.className = 'cal-cell';
      if (isCurrentMonth && today.getDate() === day) cell.classList.add('today');

      const dateEl = document.createElement('p');
      dateEl.className = 'cal-date';
      dateEl.textContent = day;
      cell.appendChild(dateEl);

      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      trashDates
        .filter((t) => t.date === iso)
        .forEach((t) => {
          const typeInfo = TRASH_TYPES[t.type] || { label: t.type, cls: '' };
          const pill = document.createElement('span');
          pill.className = `cal-pill trash-${typeInfo.cls}`;
          pill.textContent = typeInfo.label;
          cell.appendChild(pill);
        });

      trashCalGrid.appendChild(cell);
    }
  }

  trashCalPrev.addEventListener('click', () => {
    trashCalCursor = new Date(trashCalCursor.getFullYear(), trashCalCursor.getMonth() - 1, 1);
    renderTrashCalendar();
  });
  trashCalNext.addEventListener('click', () => {
    trashCalCursor = new Date(trashCalCursor.getFullYear(), trashCalCursor.getMonth() + 1, 1);
    renderTrashCalendar();
  });

  let pendingTrashDates = [];

  function renderTrashDateChips() {
    trashDateChips.innerHTML = '';
    pendingTrashDates.forEach((iso) => {
      const label = parseIsoDate(iso).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
      const chip = document.createElement('span');
      chip.className = 'date-chip';
      chip.innerHTML = `${label} <button type="button" data-date="${iso}">×</button>`;
      chip.querySelector('button').addEventListener('click', (e) => {
        pendingTrashDates = pendingTrashDates.filter((d) => d !== e.target.dataset.date);
        renderTrashDateChips();
      });
      trashDateChips.appendChild(chip);
    });
  }

  trashAddDateBtn.addEventListener('click', () => {
    const val = trashDateInput.value;
    if (!val) return;
    if (!pendingTrashDates.includes(val)) pendingTrashDates.push(val);
    trashDateInput.value = '';
    renderTrashDateChips();
  });

  function editTrashDate(id) {
    const t = trashDates.find((x) => x.id === id);
    if (!t) return;
    editingTrashId = id;
    selectedTrashType = t.type;
    trashTypePicker.querySelectorAll('.trash-type-btn').forEach((b) =>
      b.classList.toggle('selected', b.dataset.type === t.type)
    );
    trashDateInput.value = t.date;
    pendingTrashDates = [];
    renderTrashDateChips();
    trashAddDateBtn.classList.add('hidden');
    trashError.classList.add('hidden');
    trashForm.classList.remove('hidden');
    trashSave.textContent = 'Zapisz zmiany';
  }

  function resetTrashForm() {
    editingTrashId = null;
    selectedTrashType = null;
    trashTypePicker.querySelectorAll('.trash-type-btn').forEach((b) => b.classList.remove('selected'));
    trashDateInput.value = '';
    pendingTrashDates = [];
    renderTrashDateChips();
    trashAddDateBtn.classList.remove('hidden');
    trashError.classList.add('hidden');
    trashSave.textContent = 'Zapisz';
  }

  function deleteTrashDate(id) {
    trashDates = trashDates.filter((t) => t.id !== id);
    renderTrashList();
    if (!trashCalendarView.classList.contains('hidden')) renderTrashCalendar();
    saveTrash();
  }

  trashAddBtn.addEventListener('click', () => {
    const willShow = trashForm.classList.contains('hidden');
    if (willShow) resetTrashForm();
    trashForm.classList.toggle('hidden');
  });

  trashCancel.addEventListener('click', () => {
    trashForm.classList.add('hidden');
    resetTrashForm();
  });

  trashSave.addEventListener('click', () => {
    const type = selectedTrashType;

    if (!type) {
      trashError.textContent = 'Wybierz typ i datę.';
      trashError.classList.remove('hidden');
      return;
    }

    if (editingTrashId) {
      const date = trashDateInput.value;
      if (!date) {
        trashError.textContent = 'Wybierz typ i datę.';
        trashError.classList.remove('hidden');
        return;
      }
      trashError.classList.add('hidden');
      trashDates = trashDates.map((t) => (t.id === editingTrashId ? { ...t, type, date } : t));
    } else {
      // Combine any chip dates with whatever's currently in the date field,
      // so a single click on the current date still works without needing
      // "+ Dodaj datę" first.
      const finalDates = [...pendingTrashDates];
      if (trashDateInput.value && !finalDates.includes(trashDateInput.value)) {
        finalDates.push(trashDateInput.value);
      }
      if (finalDates.length === 0) {
        trashError.textContent = 'Wybierz typ i przynajmniej jedną datę.';
        trashError.classList.remove('hidden');
        return;
      }
      trashError.classList.add('hidden');
      finalDates.forEach((date) => {
        trashDates.push({
          id: 't' + Date.now() + Math.random().toString(36).slice(2, 7),
          type,
          date,
        });
      });
    }

    trashForm.classList.add('hidden');
    resetTrashForm();
    renderTrashList();
    if (!trashCalendarView.classList.contains('hidden')) renderTrashCalendar();
    saveTrash();
    checkTrashNotify();
  });

  trashTabList.addEventListener('click', () => {
    trashTabList.classList.add('active');
    trashTabCalendar.classList.remove('active');
    trashListView.classList.remove('hidden');
    trashCalendarView.classList.add('hidden');
  });

  trashTabCalendar.addEventListener('click', () => {
    trashTabCalendar.classList.add('active');
    trashTabList.classList.remove('active');
    trashCalendarView.classList.remove('hidden');
    trashListView.classList.add('hidden');
    renderTrashCalendar();
  });

  async function updateTrashNotifBanner() {
    const dismissed = localStorage.getItem('payment-reminders:trashBannerDismissed') === '1';
    const supported = 'Notification' in window;
    const show = supported && Notification.permission === 'default' && !dismissed;
    trashNotifBanner.classList.toggle('hidden', !show);
  }

  trashNotifEnable.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    await Notification.requestPermission();
    updateNotifBanner();
    updateTrashNotifBanner();
    if (Notification.permission === 'granted') registerPush();
  });

  trashNotifDismiss.addEventListener('click', () => {
    localStorage.setItem('payment-reminders:trashBannerDismissed', '1');
    updateTrashNotifBanner();
  });

  function checkTrashNotify() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    // Push notifications (server-side) already cover this device — firing
    // our own local notification too would duplicate it.
    if (pushActive) return;
    const todayStr = new Date().toDateString();
    let changed = false;

    trashDates.forEach((t) => {
      const d = daysUntilDate(t.date);
      const notifKey = t.id;
      if (d === 1 && trashLastNotified[notifKey] !== todayStr) {
        const typeInfo = TRASH_TYPES[t.type] || { label: t.type };
        new Notification('Wywóz śmieci jutro', { body: `${typeInfo.label} — jutro jest dzień wywozu.` });
        trashLastNotified[notifKey] = todayStr;
        changed = true;
      }
    });

    if (changed) saveTrashLastNotified();
  }

  // ============================= OSZCZĘDNOŚCI (Savings) =============================

  const OZ_TO_G = 31.1034768; // troy ounce → grams

  const METAL_LABELS = { gold: 'Złoto', silver: 'Srebro' };
  const CURRENCY_LABELS = { PLN: 'PLN', EUR: 'EUR', USD: 'USD' };

  let editingSavingsId = null;
  let vaultTotal = 0;
  let investTotals = { total: 0, spent: 0, gain: 0 };

  function updateFundTotals() {
    fundGrandTotalEl.textContent = fmt(vaultTotal + investTotals.total);
    invGrandTotalEl.textContent = fmt(investTotals.total);
    if (investTotals.spent > 0) {
      const g = investTotals.gain;
      const pct = (g / investTotals.spent) * 100;
      const sign = g > 0 ? '+' : g < 0 ? '−' : '';
      fundGainEl.textContent = `${sign}${fmt(Math.abs(g))} (${sign}${Math.abs(pct).toLocaleString('pl-PL', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%) na inwestycjach`;
      fundGainEl.className = 'header-sub ' + (g >= 0 ? 'pos' : 'neg');
    } else {
      fundGainEl.textContent = '';
    }
  }

  function showFundTab(name) {
    const vault = name === 'vault';
    fundTabVault.classList.toggle('active', vault);
    fundTabInvest.classList.toggle('active', !vault);
    fundTabVault.setAttribute('aria-selected', String(vault));
    fundTabInvest.setAttribute('aria-selected', String(!vault));
    fundVaultPanel.classList.toggle('hidden', !vault);
    fundInvestPanel.classList.toggle('hidden', vault);
    localStorage.setItem('payment-reminders:fundTab', name);
    // Po zakończeniu bieżącego kodu (wykresy są zdefiniowane niżej w pliku).
    setTimeout(() => (vault ? refreshVaultChart() : investments.refreshChart()), 0);
  }

  fundTabVault.addEventListener('click', () => showFundTab('vault'));
  fundTabInvest.addEventListener('click', () => showFundTab('invest'));

  const investments = createInvestments({
    db, ref, onValue, dbSet,
    container: fundInvestPanel,
    getRates: () => ratesState,
    fmt,
    escapeHtml,
    onTotalChange: (t) => { investTotals = t; updateFundTotals(); },
    onRefresh: () => loadRates(),
    onSyncError: () => {
      syncStatusEl.textContent = 'Nie udało się zapisać lub odczytać inwestycji. Sprawdź połączenie albo reguły bazy w Firebase.';
      syncStatusEl.className = 'sync-note error';
    },
  });
  showFundTab(localStorage.getItem('payment-reminders:fundTab') === 'invest' ? 'invest' : 'vault');
  let selectedSavingsKind = 'money';
  let selectedSavingsUnit = 'g';
  let selectedSavingsOz = null;

  // --- Fetching live rates ---
  // EUR/PLN, USD/PLN and the gold price all come from NBP's free public
  // Web API (no key needed). Silver isn't published by NBP, so it comes
  // from a secondary source (Stooq) converted via the USD rate above —
  // if that fetch fails (e.g. blocked by the browser), silver just shows
  // as unavailable rather than breaking the rest of the page.

  async function fetchNbpRates() {
    const res = await fetch('https://api.nbp.pl/api/exchangerates/tables/A/?format=json');
    if (!res.ok) throw new Error('NBP rates request failed');
    const data = await res.json();
    const rates = (data && data[0] && data[0].rates) || [];
    const eur = rates.find((r) => r.code === 'EUR');
    const usd = rates.find((r) => r.code === 'USD');
    return {
      eurPln: eur ? eur.mid : null,
      usdPln: usd ? usd.mid : null,
    };
  }

  async function fetchNbpGold() {
    const res = await fetch('https://api.nbp.pl/api/cenyzlota/?format=json');
    if (!res.ok) throw new Error('NBP gold request failed');
    const data = await res.json();
    const entry = Array.isArray(data) ? data[0] : null;
    return entry ? entry.cena : null; // PLN per gram, 1000 fineness
  }

  async function fetchSilverPlnPerGram(usdPln) {
    // Stooq's CSV endpoint isn't guaranteed to allow browser fetches from
    // other origins — this is wrapped so a failure here doesn't break
    // the rest of the Oszczędności section.
    const res = await fetch('https://stooq.com/q/l/?s=xagusd&f=sd2t2c&h&e=csv');
    if (!res.ok) throw new Error('Silver price request failed');
    const text = await res.text();
    const lines = text.trim().split('\n');
    if (lines.length < 2) throw new Error('Unexpected silver price format');
    const cols = lines[1].split(',');
    const usdPerOz = parseFloat(cols[cols.length - 1]);
    if (!usdPln || isNaN(usdPerOz)) throw new Error('Could not compute silver price');
    return (usdPerOz * usdPln) / OZ_TO_G;
  }

  async function loadRates() {
    savingsRatesNote.textContent = 'Ładowanie kursów…';
    savingsRatesNote.className = 'sync-note';

    let eurPln = null, usdPln = null, goldPlnPerGram = null;
    let anyError = false;

    try {
      const r = await fetchNbpRates();
      eurPln = r.eurPln;
      usdPln = r.usdPln;
    } catch (e) {
      console.error('Failed to fetch EUR/USD rates', e);
      anyError = true;
    }

    try {
      goldPlnPerGram = await fetchNbpGold();
    } catch (e) {
      console.error('Failed to fetch gold price', e);
      anyError = true;
    }

    // Silver is skipped for now (see fetchSilverPlnPerGram above, kept
    // dormant) — uncomment the block below to bring it back later.
    // let silverPlnPerGram = null;
    // try { silverPlnPerGram = await fetchSilverPlnPerGram(usdPln); } catch (e) {}

    ratesState = {
      eurPln, usdPln, goldPlnPerGram, silverPlnPerGram: null,
      fetchedAt: Date.now(),
      silverError: false,
    };

    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    if (anyError) {
      savingsRatesNote.textContent = `Część kursów nie została pobrana (spróbuj odświeżyć). Ostatnia próba: ${time}`;
      savingsRatesNote.className = 'sync-note error';
    } else {
      savingsRatesNote.textContent = `Kursy zaktualizowane o ${time} (NBP)`;
      savingsRatesNote.className = 'sync-note live';
    }

    renderSavings();
    investments.render();
  }

  savingsRefreshRates.addEventListener('click', loadRates);

  // --- Valuation ---

  function savingsItemValuePln(item) {
    if (item.kind === 'money') {
      if (item.currency === 'PLN') return item.amount;
      if (item.currency === 'EUR') return ratesState.eurPln ? item.amount * ratesState.eurPln : null;
      if (item.currency === 'USD') return ratesState.usdPln ? item.amount * ratesState.usdPln : null;
      return null;
    }
    // metal
    const grams = item.unit === 'oz' ? item.amount * OZ_TO_G : item.amount;
    const pricePerGram = item.metal === 'gold' ? ratesState.goldPlnPerGram : ratesState.silverPlnPerGram;
    return pricePerGram ? grams * pricePerGram : null;
  }

  function savingsItemLabel(item) {
    if (item.kind === 'money') {
      return `${item.amount} ${CURRENCY_LABELS[item.currency] || item.currency}`;
    }
    return `${item.amount} ${item.unit === 'oz' ? 'oz' : 'g'} — ${METAL_LABELS[item.metal] || item.metal}`;
  }

  // --- Wykres Skarbca ---
  // Obecny stan Skarbca przeliczony po historycznych kursach NBP: pokazuje,
  // jak kursy złota i walut zmieniały jego wartość. Dopłaty gotówki nie są
  // widoczne, bo Skarbiec nie zapisuje dat wpłat.

  const VAULT_PARTS = [
    { key: 'gold', label: 'Złoto' },
    { key: 'USD', label: 'Dolary' },
    { key: 'EUR', label: 'Euro' },
    { key: 'PLN', label: 'Gotówka PLN' },
  ];

  async function computeVaultSeries(range) {
    const usable = savingsItems.filter((i) => i.kind === 'money' || i.metal === 'gold');
    if (!usable.length) return { days: [], series: [], empty: 'Dodaj coś do Skarbca, a pojawi się wykres.' };
    const from = rangeStart(range, null);
    const days = dayRange(from, isoDay(new Date()));
    const kinds = new Set();
    usable.forEach((i) => {
      if (i.kind === 'metal') kinds.add('gold');
      else if (i.currency === 'EUR') kinds.add('eur');
      else if (i.currency === 'USD') kinds.add('usd');
    });
    const nbp = kinds.size ? await loadNbpHistory(from, [...kinds]) : null;
    const rate = {
      gold: kinds.has('gold') ? carryForward(days, nbp.gold) : null,
      EUR: kinds.has('eur') ? carryForward(days, nbp.eur) : null,
      USD: kinds.has('usd') ? carryForward(days, nbp.usd) : null,
    };
    // Dziś: te same kursy co w tabeli Skarbca, żeby koniec wykresu zgadzał się z sumą.
    const lastI = days.length - 1;
    if (rate.gold && ratesState.goldPlnPerGram) rate.gold[lastI] = ratesState.goldPlnPerGram;
    if (rate.EUR && ratesState.eurPln) rate.EUR[lastI] = ratesState.eurPln;
    if (rate.USD && ratesState.usdPln) rate.USD[lastI] = ratesState.usdPln;
    const parts = { gold: days.map(() => 0), USD: days.map(() => 0), EUR: days.map(() => 0), PLN: days.map(() => 0) };
    const amounts = { gold: 0, USD: 0, EUR: 0, PLN: 0 };
    usable.forEach((item) => {
      const amt = Number(item.amount) || 0;
      if (item.kind === 'metal') {
        const g = item.unit === 'oz' ? amt * OZ_TO_G : amt;
        amounts.gold += g;
        days.forEach((d, i) => { if (rate.gold[i] != null) parts.gold[i] += g * rate.gold[i]; });
      } else if (item.currency === 'PLN') {
        amounts.PLN += amt;
        days.forEach((d, i) => { parts.PLN[i] += amt; });
      } else if (rate[item.currency]) {
        amounts[item.currency] += amt;
        days.forEach((d, i) => { if (rate[item.currency][i] != null) parts[item.currency][i] += amt * rate[item.currency][i]; });
      }
    });
    const total = days.map((d, i) => parts.gold[i] + parts.USD[i] + parts.EUR[i] + parts.PLN[i]);
    const last = days.length - 1;
    const change = total[last] - total[0];
    const pct = total[0] ? (change / total[0]) * 100 : 0;
    const pctTxt = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + formatPl(Math.abs(n), 1) + '%';
    const amountTxt = {
      gold: `${formatPl(amounts.gold, 2, true)} g`,
      USD: `${formatPl(amounts.USD, 2, true)} $`,
      EUR: `${formatPl(amounts.EUR, 2, true)} €`,
      PLN: `${formatPl(amounts.PLN)} zł`,
    };
    const rows = VAULT_PARTS.filter((p) => amounts[p.key] > 0).map((p) => {
      const ch = parts[p.key][last] - parts[p.key][0];
      const pr = parts[p.key][0] ? (ch / parts[p.key][0]) * 100 : 0;
      const cls = ch > 0.005 ? 'pos' : ch < -0.005 ? 'neg' : '';
      return `
        <div class="vault-change-row">
          <div><p class="ledger-title">${p.label}</p><p class="ledger-sub num">${amountTxt[p.key]}</p></div>
          <p class="num vault-pct ${cls}">${p.key === 'PLN' ? 'bez zmian' : pctTxt(pr)}</p>
          <p class="num vault-amt ${cls}">${signedPl(ch)} zł</p>
        </div>`;
    }).join('');
    return {
      days,
      series: [{ values: total, color: '#8A6514', fill: true, label: 'Wartość Skarbca' }],
      head: `
        <p class="chart-label">Wartość Skarbca</p>
        <p class="chart-value num">${fmt(total[last])}</p>
        <p class="chart-sub num ${change >= 0 ? 'pos' : 'neg'}">${signedPl(change)} zł (${pctTxt(pct)}) w wybranym okresie, przez kursy złota i walut</p>`,
      tooltip: (i) => `
        <p class="num"><strong>${fmtDayFull(days[i])}</strong></p>
        <p class="num">Wartość ${fmt(total[i])}</p>
        ${amounts.gold ? `<p class="num tip-muted">Złoto ${fmt(parts.gold[i])}</p>` : ''}
        ${amounts.USD ? `<p class="num tip-muted">Dolary ${fmt(parts.USD[i])}</p>` : ''}
        ${amounts.EUR ? `<p class="num tip-muted">Euro ${fmt(parts.EUR[i])}</p>` : ''}`,
      below: `
        <div class="ledger vault-change">
          <div class="vault-change-row vault-change-head"><p>Zmiana w wybranym okresie</p><p>Kurs</p><p>Wpływ</p></div>
          ${rows}
        </div>
        <p class="hint">Wykres pokazuje, ile byłby wart obecny Skarbiec w danym dniu. Dopłaty i wypłaty gotówki go nie zmieniają, widać tylko wpływ kursów (NBP).</p>`,
    };
  }

  const vaultChartEl = document.getElementById('vault-chart');
  const vaultChart = createChartCard(vaultChartEl, {
    storageKey: 'payment-reminders:vaultChartRange',
    defaultRange: '3M',
    compute: computeVaultSeries,
    ariaLabel: 'Wykres wartości Skarbca w czasie',
  });
  let vaultChartTimer = null;
  function refreshVaultChart() {
    vaultChartEl.classList.toggle('hidden', savingsItems.length === 0);
    if (!savingsItems.length || !vaultChartEl.offsetParent) return;
    clearTimeout(vaultChartTimer);
    vaultChartTimer = setTimeout(() => vaultChart.refresh(), 250);
  }

  function renderSavings() {
    // Summary cards: one per category, plus a grand total.
    const categories = {
      PLN: { label: 'Gotówka PLN', total: 0, hasAny: false },
      EUR: { label: 'EUR (w PLN)', total: 0, hasAny: false },
      USD: { label: 'USD (w PLN)', total: 0, hasAny: false },
      gold: { label: 'Złoto (w PLN)', total: 0, hasAny: false },
    };

    let grandTotal = 0;
    let anyMissingRate = false;

    savingsItems.forEach((item) => {
      const value = savingsItemValuePln(item);
      const key = item.kind === 'money' ? item.currency : item.metal;
      if (categories[key]) categories[key].hasAny = true;
      if (value == null) {
        anyMissingRate = true;
        return;
      }
      if (categories[key]) categories[key].total += value;
      grandTotal += value;
    });

    savingsGrandTotalEl.textContent = fmt(grandTotal);
    vaultTotal = grandTotal;
    updateFundTotals();
    refreshVaultChart();

    savingsSummaryEl.innerHTML = '';
    Object.values(categories)
      .filter((c) => c.hasAny)
      .forEach((c) => {
        const card = document.createElement('div');
        card.className = 'savings-summary-card';
        card.innerHTML = `
          <div>
            <p class="savings-summary-label">${c.label}</p>
            <p class="savings-summary-value">${fmt(c.total)}</p>
          </div>
        `;
        savingsSummaryEl.appendChild(card);
      });

    if (anyMissingRate) {
      const note = document.createElement('p');
      note.className = 'sync-note error';
      note.textContent = 'Niektóre pozycje nie są wliczone do sumy — brak aktualnego kursu.';
      savingsSummaryEl.appendChild(note);
    }

    // Item list
    savingsListEl.innerHTML = '';
    savingsEmptyEl.classList.toggle('hidden', savingsItems.length !== 0);

    savingsItems.forEach((item) => {
      const value = savingsItemValuePln(item);
      const row = document.createElement('div');
      row.className = 'payment-row';
      row.innerHTML = `
        <div class="payment-top">
          <div>
            <p class="payment-name">${escapeHtml(savingsItemLabel(item))}</p>
            <p class="payment-detail">${value != null ? '≈ ' + fmt(value) : 'brak kursu'}</p>
          </div>
        </div>
        <div class="payment-actions">
          <div class="action-btns">
            <button class="savings-edit-btn" data-id="${item.id}">Edytuj</button>
            <button class="savings-del-btn" data-id="${item.id}">Usuń</button>
          </div>
        </div>
      `;
      savingsListEl.appendChild(row);
    });

    savingsListEl.querySelectorAll('.savings-edit-btn').forEach((btn) =>
      btn.addEventListener('click', () => editSavingsItem(btn.dataset.id))
    );
    savingsListEl.querySelectorAll('.savings-del-btn').forEach((btn) =>
      btn.addEventListener('click', () => deleteSavingsItem(btn.dataset.id))
    );
  }

  function selectSavingsKind(kind) {
    selectedSavingsKind = kind;
    savingsKindPicker.querySelectorAll('.savings-kind-btn').forEach((b) =>
      b.classList.toggle('selected', b.dataset.kind === kind)
    );
    savingsMoneyFields.classList.toggle('hidden', kind !== 'money');
    savingsMetalFields.classList.toggle('hidden', kind !== 'metal');
  }

  function selectSavingsUnit(unit) {
    selectedSavingsUnit = unit;
    savingsMetalFields.querySelectorAll('.savings-unit-btn').forEach((b) =>
      b.classList.toggle('selected', b.dataset.unit === unit)
    );
    savingsGramAmountBlock.classList.toggle('hidden', unit !== 'g');
    savingsOzPickerBlock.classList.toggle('hidden', unit !== 'oz');
  }

  function selectSavingsOz(oz) {
    selectedSavingsOz = oz;
    savingsOzPicker.querySelectorAll('.savings-oz-btn').forEach((b) =>
      b.classList.toggle('selected', b.dataset.oz === String(oz))
    );
  }

  savingsKindPicker.querySelectorAll('.savings-kind-btn').forEach((btn) => {
    btn.addEventListener('click', () => selectSavingsKind(btn.dataset.kind));
  });
  savingsMetalFields.querySelectorAll('.savings-unit-btn').forEach((btn) => {
    btn.addEventListener('click', () => selectSavingsUnit(btn.dataset.unit));
  });
  savingsOzPicker.querySelectorAll('.savings-oz-btn').forEach((btn) => {
    btn.addEventListener('click', () => selectSavingsOz(parseFloat(btn.dataset.oz)));
  });

  function editSavingsItem(id) {
    const item = savingsItems.find((x) => x.id === id);
    if (!item) return;
    editingSavingsId = id;
    selectSavingsKind(item.kind);
    if (item.kind === 'money') {
      sCurrency.value = item.currency;
      sMoneyAmount.value = item.amount;
    } else {
      selectSavingsUnit(item.unit);
      if (item.unit === 'oz') {
        selectSavingsOz(item.amount);
      } else {
        sMetalAmount.value = item.amount;
      }
    }
    savingsError.classList.add('hidden');
    savingsForm.classList.remove('hidden');
    savingsSave.textContent = 'Zapisz zmiany';
  }

  function resetSavingsForm() {
    editingSavingsId = null;
    selectSavingsKind('money');
    sCurrency.value = 'PLN';
    sMoneyAmount.value = '';
    selectSavingsUnit('g');
    sMetalAmount.value = '';
    selectedSavingsOz = null;
    savingsOzPicker.querySelectorAll('.savings-oz-btn').forEach((b) => b.classList.remove('selected'));
    savingsError.classList.add('hidden');
    savingsSave.textContent = 'Zapisz';
  }

  function deleteSavingsItem(id) {
    savingsItems = savingsItems.filter((i) => i.id !== id);
    renderSavings();
    saveSavings();
  }

  savingsAddBtn.addEventListener('click', () => {
    const willShow = savingsForm.classList.contains('hidden');
    if (willShow) resetSavingsForm();
    savingsForm.classList.toggle('hidden');
  });

  savingsCancel.addEventListener('click', () => {
    savingsForm.classList.add('hidden');
    resetSavingsForm();
  });

  savingsSave.addEventListener('click', () => {
    let item;
    if (selectedSavingsKind === 'money') {
      const amount = parseFloat(sMoneyAmount.value);
      if (isNaN(amount) || amount < 0) {
        savingsError.textContent = 'Podaj prawidłową kwotę.';
        savingsError.classList.remove('hidden');
        return;
      }
      item = { kind: 'money', currency: sCurrency.value, amount };
    } else if (selectedSavingsUnit === 'oz') {
      if (selectedSavingsOz == null) {
        savingsError.textContent = 'Wybierz ilość uncji.';
        savingsError.classList.remove('hidden');
        return;
      }
      item = { kind: 'metal', metal: 'gold', unit: 'oz', amount: selectedSavingsOz };
    } else {
      const amount = parseFloat(sMetalAmount.value);
      if (isNaN(amount) || amount < 0) {
        savingsError.textContent = 'Podaj prawidłową ilość.';
        savingsError.classList.remove('hidden');
        return;
      }
      item = { kind: 'metal', metal: 'gold', unit: 'g', amount };
    }
    savingsError.classList.add('hidden');

    if (editingSavingsId) {
      savingsItems = savingsItems.map((i) => (i.id === editingSavingsId ? { ...item, id: i.id } : i));
    } else {
      item.id = 'sv' + Date.now() + Math.random().toString(36).slice(2, 7);
      savingsItems.push(item);
    }

    savingsForm.classList.add('hidden');
    resetSavingsForm();
    renderSavings();
    saveSavings();
  });

  // --- Login / logout ---

  function showApp() {
    loginScreen.classList.add('hidden');
    appRoot.classList.remove('hidden');
  }

  function showLogin() {
    appRoot.classList.add('hidden');
    loginScreen.classList.remove('hidden');
    loginPassword.value = '';
    loginError.classList.add('hidden');
    loginPassword.focus();
  }

  async function attemptLogin() {
    const password = loginPassword.value;
    if (!password) {
      loginError.textContent = 'Wpisz hasło domowe.';
      loginError.classList.remove('hidden');
      return;
    }
    loginSubmit.disabled = true;
    loginSubmit.textContent = 'Logowanie…';
    try {
      await signInWithEmailAndPassword(auth, HOUSEHOLD_EMAIL, password);
      loginError.classList.add('hidden');
    } catch (e) {
      console.error('Login failed', e);
      loginError.textContent = 'Nieprawidłowe hasło. Spróbuj ponownie.';
      loginError.classList.remove('hidden');
    }
    loginSubmit.disabled = false;
    loginSubmit.textContent = 'Zaloguj się';
  }

  loginSubmit.addEventListener('click', attemptLogin);
  loginPassword.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') attemptLogin();
  });

  logoutBtn.addEventListener('click', async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.error('Sign out failed', e);
    }
  });

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      showApp();
      // Resolve push registration (if applicable) BEFORE the data
      // listeners attach — otherwise the first checkAndNotify/
      // checkTrashNotify call can race ahead of pushActive being set,
      // firing a local notification that then duplicates the push.
      if ('serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
        await registerPush();
      }
      attachDataListeners();
    } else {
      showLogin();
    }
  });

  function init() {
    loadLocalOnly();
    buildDayPicker();
    buildFilterChips();
    buildTrashTypePicker();
    updateNotifBanner();
    updateTrashNotifBanner();
    setInterval(checkAndNotify, 60 * 60 * 1000);
    setInterval(checkTrashNotify, 60 * 60 * 1000);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('service-worker.js').catch(() => {
        // Non-fatal: app still works fully without the service worker.
      });
    }
  }

  init();
})();
