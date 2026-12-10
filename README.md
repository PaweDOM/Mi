# Zarządzanie domem (Household Management)

An HTML/CSS/JS web app with five sections, sharing one login and one
Firebase backend:

- **Płatności** (Payments) — recurring bill tracking with reminders
- **Lista zakupów** (Shopping list) — two simple checklists, "Ogólne" and
  "Co miesięczne"
- **Składzik** (Pantry) — home inventory with type categories and a
  totals overview
- **Wywóz śmieci** (Trash collection) — a calendar of pickup dates with
  reminders the day before
- **Fundusz** (previously Oszczędności) — two tabs: **Skarbiec** (cash,
  foreign currency, gold valued live against NBP rates) and
  **Inwestycje** (ETFs, stocks and Polish treasury bonds)

Installable as a PWA, no build step, backed by Firebase so anyone logged
in with the household password sees the same live data.

## Płatności (Payments)

- Add/edit/delete payments (name, amount, due day)
- Set frequency per payment: every month, every 2 months, or one-time
  ("Jednorazowo") — a one-time payment uses a specific date instead of a
  recurring day-of-month, and only appears in the main list during the
  calendar month it's actually due
- One-time payments due in a *different* month still show up in a
  separate "Jednorazowe w innych miesiącach" section at the bottom of the
  list, so you can always edit or delete them (e.g. a test entry, or a
  bill scheduled a few months out) — they just aren't counted in the
  current month's total and don't clutter the main list
- Assign each payment to "Paweł", "Marta", or "Ogólne" — filter the list
  and calendar by person using the chips above the view
- Pick the due day from a 1–31 grid picker instead of typing a number
- Notes field for account/company details (e.g. "mBank ...1234")
- Calendar view: a full month grid showing every bill on its due date
  (only shown in months it's actually due, for every-2-months bills)
- See at a glance which bills are overdue, due soon, or paid
- Mark a bill as paid for its current cycle
- Amounts shown in PLN
- Reminders are combined: one notification listing every payment that is
  currently within its "remind me X days before" window (e.g. "Internet —
  120,00 zł (za 2 dni)"), instead of one notification per payment
- Paid payments sink to the bottom of the list; once the cycle rolls over
  they count as unpaid again and move back up among the active ones
- Browser notifications, checked hourly and whenever the tab regains focus

Note: a monthly bill is due every month on its chosen day. A bi-monthly
("every 2 months") bill is anchored to the month you created it (or the
month you last changed its frequency) and recurs every 2 months from
there.

## Lista zakupów (Shopping list)

- Three checklists: "Ogólne" (general), "Internetowe" (online) and
  "Co miesięczne" (monthly recurring shopping)
- Add an item, check it off, or delete it. On a phone, the keyboard stays
  open after adding an item until you close it yourself
- "Ogólne" and "Internetowe" behave identically: checked items sink to
  the bottom (two separate lists under the hood), and you can reorder
  with the ⠿ handle (mouse or finger, via SortableJS) or the ▲/▼ buttons.
  Items can never move between the checked and unchecked groups by
  reordering; uncheck first if you want that
- "Usuń odznaczone" (Ogólne and Internetowe only) removes all checked
  items at once, after a confirmation. It only appears when something is
  checked
- "Co miesięczne" items also get a type: Dom, Kaziczek, Rosa, or Inne —
  the list is presented grouped under those headings, and the ▲/▼
  buttons move an item within its own type group (no drag handle, no
  bulk delete here)
- Each list shows its own separate unchecked-item count in the header
- No notifications for this section

## Składzik (Pantry)

- Add items you have in storage: name, amount, a free-text unit
  (e.g. "kg", "szt", "opak."), and a type category
- Type categories: puszka/ki (cans), mąka/ki (flour), makaron/ny (pasta),
  butelka/ki (bottles), słoik/ki (jars), paczka/ki (packages)
- Edit or delete any entry
- "Podsumowanie" (overview) tab groups entries first by type category,
  then by matching name + unit within that type, showing a summed total —
  e.g. if you've logged flour three separate times, it shows one combined
  total under the "mąka/ki" heading rather than three separate lines
- No notifications for this section (items don't have due dates)

## Wywóz śmieci (Trash collection)

- Add collection dates with a type: BIO (brown), Zmieszane/mixed (grey),
  or Segregowane/sorted (yellow)
- Add several dates at once for the same type: pick a date, click
  "+ Dodaj datę" to stage it as a chip, repeat, then Save adds them all
  together — faster than adding one at a time. (Editing an existing entry
  still edits just that one date.)
- "Upcoming" list shows all dates sorted, with past ones dimmed
- Calendar view shows every date as a color-coded pill, with prev/next
  month navigation
- Browser notification the day before a collection date
- Dates are entered and edited manually in the app — there's no automatic
  municipal calendar lookup, so keep it updated as your local schedule
  changes (e.g. holidays shifting pickup days)

## Fundusz → Inwestycje

- ETFs (presets: FTSE All-World VWCE.DE, S&P 500 SXR8.DE, NASDAQ 100
  SXRV.DE, or any other ticker), stocks (Yahoo tickers, e.g. PZU.WA)
  and treasury bonds (OTS, ROR, DOR, TOS, COI, EDO, ROS, ROD)
- ETFs/stocks: every purchase is stored separately (date, units —
  fractional allowed — and amount paid in PLN). The row shows units,
  current value in PLN and gain; the amount spent and current price
  are shown in grey in brackets. Tap a row for the purchase list,
  average cost, adding a purchase, manual price and deleting
- Prices come from `/prices` in the database, written hourly by the
  `updateInvestmentPrices` Cloud Function (see
  `functions-snippet/investments-prices.js` — paste it into your
  existing functions/index.js and deploy). Without it, set a price by
  hand in the row's details. EUR/USD → PLN uses the NBP rate
- Bonds: pick the type (term is filled in automatically), purchase
  date, count (100 zł each), first-period rate and, for COI/EDO/ROS/ROD,
  the margin over inflation. When a new interest year starts, the app
  shows a banner (no push notifications) until you type the new rate in. Values are estimates before the 19%
  tax and without early-redemption fees
- Data lives in `/investments`; nothing in Skarbiec changed
- Charts (charts.js): Inwestycje — value vs. deposits since the first
  purchase, rebuilt from purchase dates + `prices-history.json` (daily
  closes written by the prices workflow) + NBP FX history. Skarbiec —
  current holdings valued at historical NBP gold/EUR/USD rates, with a
  per-asset change table. Ranges 1M / 3M / 1R / Wszystko

## Fundusz → Skarbiec (Savings)

- Add two kinds of entries: **Pieniądze** (money — pick a currency, PLN/
  EUR/USD, and an amount) or **Kruszec** (gold — silver is skipped for
  now, see below)
- For gold, pick a unit: grams (any amount) or troy ounces, where the
  ounce amount is one of four fixed common bullion-coin sizes: 1/10,
  1/4, 1/2, or 1 oz
- Values are converted to PLN live using current market rates: EUR/PLN,
  USD/PLN, and the gold price all come from the National Bank of
  Poland's free public Web API (`api.nbp.pl`) — official, no API key
  needed
- Rates refresh automatically when you open the tab if they're more
  than 6 hours old, or anytime via "Odśwież kursy"
- Summary cards show a running total **per category** (cash PLN, EUR
  in PLN-equivalent, USD in PLN-equivalent, gold in PLN) plus **one
  grand total** across everything
- Edit or delete any entry the same way as other sections
- No notifications for this section

### Silver (currently disabled)

Silver was intentionally left out for now since NBP doesn't publish it
(only gold) and a secondary source would've been needed. The plumbing
for it (`fetchSilverPlnPerGram`, using Stooq converted via the USD
rate) is still in `app.js`, just not called — re-enabling it means
uncommenting a few lines in `loadRates()`, adding a silver option back
to the metal picker, and adding the `silver` category back into the
summary. Worth noting if you do: Stooq's endpoint isn't built with CORS
in mind the way NBP's is, so it may need routing through the Cloud
Function you already have running for push notifications, turned into
a small proxy — ask if this comes up.

## Shared login

All five sections sit behind one shared household password (Firebase
Authentication, Email/Password).

## Firebase setup

This app expects a Firebase project with **Realtime Database** and
**Authentication (Email/Password)** both enabled. The config is already
embedded at the top of `app.js` (`firebaseConfig`) — if you fork this for
your own project, replace it with your own project's config from the
Firebase console (Project settings → your web app).

### One-time setup for the shared login

1. In Firebase console → Build → Authentication → Sign-in method, enable
   the **Email/Password** provider.
2. In Authentication → Users, click "Add user." Use the email
   `household@payment-reminders.local` (this must match the
   `HOUSEHOLD_EMAIL` constant near the top of `app.js`) and choose
   whatever password you want the household to use.
3. That's it — anyone who knows the password can log in on the app's
   login screen. There's only one shared account, not separate logins
   per person; the "Assigned to" field in the Płatności section is just
   a label, not a real per-user permission system.

To change the password later, go to Authentication → Users, find that
one user, and reset its password from the console.

### Database rules

```json
{
  "rules": {
    "payments": { ".read": "auth != null", ".write": "auth != null" },
    "paidStatus": { ".read": "auth != null", ".write": "auth != null" },
    "pantry": { ".read": "auth != null", ".write": "auth != null" },
    "trash": { ".read": "auth != null", ".write": "auth != null" },
    "shopping": { ".read": "auth != null", ".write": "auth != null" },
    "savings": { ".read": "auth != null", ".write": "auth != null" },
    "fcmTokens": { ".read": "auth != null", ".write": "auth != null" },
    "pushNotified": { ".read": true, ".write": true },
    "pushTrashNotified": { ".read": true, ".write": true }
  }
}
```

Paste this into Firebase console → Realtime Database → Rules → Publish.
Only someone logged in with the household password can read or write any
of the app's data, and these rules don't expire. The last three paths
(`fcmTokens`, `pushNotified`, `pushTrashNotified`) support push
notifications — see the separate `household-app-functions` project for
the Cloud Function that actually sends them, since a browser tab alone
can't send notifications while it's closed.

### Push notifications (optional but recommended)

Browser notifications only fire while the app is open in a tab. For
notifications that work even with the app fully closed, deploy the
Cloud Function in the `household-app-functions` project — it runs on a
schedule and pushes reminders to every device that's granted
notification permission in this app. See that project's own README for
setup (it requires upgrading Firebase to the Blaze plan, but stays free
in practice for a household's worth of usage).

## Running it locally

No build tools or dependencies needed. Any static file server works, e.g.:

```bash
npx serve .
# or
python3 -m http.server 8000
```

Then open the printed URL in your browser. (Opening `index.html` directly
as a `file://` URL mostly works too, but the service worker and PWA
install prompt require serving it over `http://` or `https://`.)

## Deploying it for real

Since it's just static files, you can host it anywhere:
- **GitHub Pages**: push this folder to a repo, enable Pages in settings
- **Netlify / Vercel**: drag-and-drop the folder or connect the repo
- **Your own server**: copy the files into any web root (Apache, Nginx, etc.)

## Installing as an app

Once hosted (or running locally over http), open it in Chrome/Edge and
look for the "Install" icon in the address bar, or in Safari on iOS use
"Share → Add to Home Screen." This gives you an app-like window/icon
without any app store.

## Important limitations

**Notifications only fire while a tab is loaded.** Browsers don't allow
web pages to schedule notifications when the browser itself is fully
closed (that requires the Push API plus a server, which is out of scope
here). If you keep a tab or the installed PWA open, you'll get reminders
reliably (checked hourly and on tab focus). If it's fully closed, you'll
be caught up immediately the next time you open it.

**Requires an internet connection.** All data lives in Firebase, so the
app needs network access to load or save anything. The service worker
still caches the app's own files for fast loading, but the data itself
won't load without a connection.

If you want reminders that work even with everything closed, the desktop
(Electron) or mobile (Expo) versions of the Płatności section handle that
natively — worth asking for if this matters to you.

## Project structure

```
index.html          # App markup: login screen + 5 sections + bottom nav
style.css            # Styling ("bank statement" look: navy header, ledger tables)
app.js               # App logic: auth, storage, rendering, notifications
investments.js       # Fundusz → Inwestycje (ETFs, stocks, bonds)
functions-snippet/   # Cloud Function code to paste into your functions
manifest.json        # PWA manifest (name, icons, install behavior)
service-worker.js    # Offline caching of the app's own files
```

## Customizing

- **Check frequency**: change `60 * 60 * 1000` in `app.js` (`init` function).
- **Payment notification lead time default**: change the `2` in `daysBefore ?? 2`.
- **Trash notification lead time**: currently fixed at 1 day before
  (`d === 1` in `checkTrashNotify`) — change that condition to adjust.
- **Icons**: add your own `icon-192.png` / `icon-512.png` next to
  `manifest.json` for a custom app icon when installed (any square PNGs
  work — the manifest already references these filenames).
