# Workout Tracker: notes for Codex

Plain HTML/CSS/JS app, no bundler. Same code runs in a browser, the Electron desktop app (`main.js`, `preload.js`,
`datafile.js`) and the Android app (Capacitor; `scripts/build-www.js` adds `js/mobile.js` + `js/ota.js`).
The renderer uses native ES modules. `js/start.js` imports the views, which register with `App` and `Views`.
On Android, `js/android.js` installs the platform adapter and updates before startup. Use explicit relative imports
with .js extensions. Electron main/preload and Node scripts remain CommonJS.

## How we work
- Work goes in reviewed, approved steps. Do only the approved items; list anything else you notice instead of fixing it.
- Keep changes small and explain each one. Every fix gets a test that fails without it.
- End each step with exact manual checks for the user, especially for Android (it can't be run here).

## Tests
- `npm test` runs `node --experimental-vm-modules --test test/*.test.js`. No dependencies, and keep it that way.
- `test/helpers.js` runs the **real** app modules in a `vm` sandbox with a tiny fake DOM:
  `await storeEnv()` = data layer, `await appEnv({ files, realUI })` = app shell + views (records toasts, scripted `confirm`).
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
  localStorage fallbacks in `store.js`. Keep all of them in sync. Optional, phone only so far: `saveBackup` (last-good
  copy, written by `Store.init` after a good load) and `loadBackups` (copies the recovery screen offers). On the phone
  every file write goes through `safeWrite` (temporary file + rename), never a plain `Filesystem.writeFile`.
- **Schema:** data carries `version`. To change the shape, bump `SCHEMA` in `store.js` and add
  `MIGRATIONS[oldVersion]`. Data from a newer version is refused, never saved over.
- **Number settings** go through `H.checkSetting` (input) and `cleanSettings` (on load).
- All user text in HTML templates goes through `H.esc`.

## Errors
- `App.render` is the error boundary: a page that throws shows an error card. Uncaught errors and rejections become one
  toast (at most one every 3 s). Don't add blanket try/catch that hides errors from these.

## Design
- Liquid glass (`css/glass.css`, followed by motion and accessibility overrides) over a soft colour wallpaper (`body::after`),
  one blue accent, pill and circle controls. Glass is only for chrome that floats over content: give it
  `class="glass"` (+ `thick` / `clear` / `tinted` / `interactive`, see the comment there; `js/glass.js` moves the
  rim light) instead of hand-made blur. Content (cards, buttons, inputs) uses plain fills; never glass inside glass.
  View-transition names only exist during a page switch (`.page-switch`): a permanent one blocks backdrop blur.
  `.glass.lens` (tab bar, toast) also bends the backdrop at its edges: an SVG displacement map from `js/glass.js`,
  Chromium only (`html.lens-on`); size its `feImage` in percent, since pixel sizes get multiplied by the pixel ratio.
  Settings → "Glass speed test" measures scrolling with lens, blur only and no glass on the device itself.
  Keep the native Android assets (widget, splash, notification colour) in step with the web colours.

## Roadmap (from the review, 2026-12-06)
- Done: phase 1 (protect data, error boundary), phase 2 (core tests, edit-workout validation, schema version,
  settings validation, save on hide), phase 3 (kg↔lb conversion incl. CSV `weight_unit`; photos in backups,
  removed after delete-all once no safety copy lists them), phase 4 (dialog keyboard handling; Undo for deleting
  sessions, routines and programs; favicon and README; `npm run lint`) and phase 5 (math in `js/calc.js`, saving in
  `store.js`; `mobile.js` listens to `timer-started`/`timer-stopped`/`theme-applied`; caches keyed on `Store.rev`;
  History in pages).
- Phase 6 progress includes signed OTA updates, a shared release label, Node and Electron CI,
  the write queue in `js/save-queue.js` and CSV conversion in `js/csv.js`.
- Before public release, arrange Android release signing, a configurable update URL and desktop packaging.
