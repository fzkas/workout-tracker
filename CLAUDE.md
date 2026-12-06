# Workout Tracker: notes for Claude

Plain HTML/CSS/JS app, no bundler. Same code runs in a browser, the Electron desktop app (`main.js`, `preload.js`,
`datafile.js`) and the Android app (Capacitor; `scripts/build-www.js` adds `js/mobile.js` + `js/ota.js`).
Each `js/*.js` file is an IIFE that puts one global on `window` (`Store`, `H`, `UI`, `App`, `Views.*`, `DataIO`, …);
load order is the `<script>` order in `index.html`.

## How we work
- Work goes in reviewed, approved steps. Do only the approved items; list anything else you notice instead of fixing it.
- Keep changes small and explain each one. Every fix gets a test that fails without it.
- End each step with exact manual checks for the user, especially for Android (it can't be run here).

## Tests
- `npm test` runs `node --test test/*.test.js`. No dependencies, and keep it that way.
- `test/helpers.js` runs the **real** app scripts in a `vm` sandbox with a tiny fake DOM:
  `storeEnv()` = data layer, `appEnv({ files, realUI })` = app shell + views (records toasts, scripted `confirm`).
  Use `plain()` before `deepEqual` on sandbox objects. Use `TEST_VERBOSE=1` to see the app's console errors.
- Desktop end to end: `WORKOUT_DATA_DIR=<tmp> SMOKE_PHASE=write npm run smoke`, then `SMOKE_PHASE=read`.
  Never point `WORKOUT_DATA_DIR` at real data.

## Data safety rules (don't weaken these)
- **Never overwrite data that failed to load.** `Store.loadError` is set and `Store.save()` does nothing until the
  user chooses on the recovery screen (`app.js`). Storage adapters must *throw* on a read error and return `null` only
  when there is truly no data yet.
- **Destructive actions take a safety copy first:** `await DataIO.safetyCopy(reason)` (resolves false = abort), then
  a toast with `{ action: 'Undo', onAction: DataIO.restoreSafetyCopy }`. Add new reasons to `REASONS` in `dataio.js`.
- **Storage adapter** (`window.desktop`): `load, save, saveSync, keepAside, saveSnapshot, loadSnapshot`. It is
  implemented twice, in `preload.js`→`main.js`→`datafile.js` (desktop) and in `js/mobile.js` (Android), with
  localStorage fallbacks in `store.js`. Keep all of them in sync.
- **Schema:** data carries `version`. To change the shape, bump `SCHEMA` in `store.js` and add
  `MIGRATIONS[oldVersion]`. Data from a newer version is refused, never saved over.
- **Number settings** go through `H.checkSetting` (input) and `cleanSettings` (on load).
- All user text in HTML templates goes through `H.esc`.

## Errors
- `App.render` is the error boundary: a page that throws shows an error card. Uncaught errors and rejections become one
  toast (at most one every 3 s). Don't add blanket try/catch that hides errors from these.

## Design
- Liquid glass (the "LIQUID GLASS" layer at the end of `styles.css`) over a soft colour wallpaper (`body::after`),
  one blue accent, pill and circle controls. Glass is only for chrome that floats over content: give it
  `class="glass"` (+ `thick` / `clear` / `tinted` / `interactive`, see the comment there; `js/glass.js` moves the
  rim light) instead of hand-made blur. Content (cards, buttons, inputs) uses plain fills; never glass inside glass.
  View-transition names only exist during a page switch (`.page-switch`): a permanent one blocks backdrop blur.
  `.glass.lens` (tab bar, toast) also bends the backdrop at its edges: an SVG displacement map from `js/glass.js`,
  Chromium only (`html.lens-on`); size its `feImage` in percent, since pixel sizes get multiplied by the pixel ratio.
  Settings → "Glass speed test" measures scrolling with lens, blur only and no glass on the device itself.
  Keep the native Android assets (widget, splash, notification colour) in step with the web colours.

## Roadmap (from the review, 2026-12-06)
- Done: phase 1 (protect data, error boundary) and phase 2 (core tests, edit-workout validation, schema version,
  settings validation, save on hide).
- Phase 3: convert kg↔lb when switching units (and the CSV `weight_unit`); include photos in backups and remove them on delete-all.
- Phase 4: dialogs (focus trap, give focus back, Enter confirms); Undo for deleting sessions, routines and programs;
  the green favicon in `index.html` and stale README text; lint.
- Phase 5: split saving from the math in `store.js`; stop `mobile.js` rewriting `UI.Timer`/`App.applyTheme`;
  cache sorted history and records, and redraw less.
- Phase 6 (before any public release): signed over-the-air updates; an Android release key (decide early: changing
  keys forces a reinstall); a configurable update URL; a packaged desktop app; one version number; CI.
