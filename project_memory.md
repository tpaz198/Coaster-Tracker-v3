# Coaster Tracker v3 — Project Memory

## 🏗️ Modular v3 Architecture
The application has been refactored from a single-file monolith into native ES Modules:
* `index.html` — Semantic HTML shell, modals, and `<script type="module" src="./js/main.js">`.
* `css/tokens.css` — Light/Dark theme CSS variables and design tokens.
* `css/styles.css` — Layout, component, table, chart, and media query styles.
* `js/state.js` — Global state container (`AppState`), `Utils`, and shared state bindings.
* `js/storage.js` — `localforage` persistence, New Year rollover, ranking normalization, and data refresh.
* `js/render.js` — `Stats`, `Filters`, `Render` (Credits grid, Table, Rankings), and `RankingsSync`.
* `js/modals.js` — `Modals`, `Forms` (Add/Edit credit), and `Tabs` controller.
* `js/charts.js` — `GeneralStats`, `Chart` (Comparison), `OverTimeChart`, and responsive aspect ratio sync.
* `js/exporter.js` — PNG and ZIP chart export functions.
* `js/main.js` — Event listener registration and `init()` sequence.
* `master_coasters.json` & `thomas_tracker_profile.json` — Hybrid serverless JSON database files.

## ⚠️ AI Agent Directives (Agy CLI)
* Read and edit ONLY the specific module file (`js/*.js` or `css/*.css`) relevant to the task.
* Never merge CSS or JS back into `index.html`.
* Run `npx playwright test` to validate changes across Desktop 1440p and Mobile viewports.
