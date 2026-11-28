# FIN AURA

Frontend-only personal finance manager built with HTML5, CSS3, Vanilla JavaScript and Browser LocalStorage.

## Run

Open `index.html` in a browser, or serve this folder with any static file server.

## Storage

All records are saved immediately under the `finaura.v1.*` LocalStorage namespace:

- `transactions` — single ledger for income and expenses
- `budgets` — monthly overall and category budgets
- `goals` — savings goals
- `recurring` — recurring expense rules
- `categories` — custom categories
- `settings` — currency and app settings
- `theme` — light/dark preference

Demo data is seeded on first launch. Use **Settings → Reset demo data** or **Clear all data** to control it.

## Structure

- `css/tokens.css` — preserved FIN AURA design token system (unchanged)
- `css/styles.css` — component styles using only those tokens
- `js/` — small, focused modules for storage, state, UI, filters, each financial module, analytics, reports and boot/navigation
