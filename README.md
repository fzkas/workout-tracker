# Rise

A self-contained workout tracker for desktop, Android and the browser. No account, no bundler — plain HTML/CSS/JS.

## Desktop app (Electron)

Launch **Rise** from the app launcher, or from this folder:

```bash
npm start
```

- Data is saved to `~/.config/Workout Tracker/workouts.json` (`workouts.bak.json` is refreshed after a successful validated load).
  **Tracker → Open data folder** opens it.
- Menu shortcuts: Ctrl+N start empty workout, Ctrl+Shift+N new workout template, Ctrl+R resume, Ctrl+T timer,
  Ctrl+1…7 switch pages, Ctrl+, settings, Ctrl+S export backup, Ctrl+O import backup, Alt+←/→ back/forward.
  Press Alt to show the menu bar.
- You get a desktop notification when the rest timer ends while the window is in the background.
- Unit tests and lint (no dependencies, Node 22+): `npm test`, `npm run lint`. GitHub Actions runs both on every push
  to `main` and every pull request (`.github/workflows/ci.yml`, Node 22 / 24 / 26).
  CI repeats the tests in Europe/Budapest on Node 24 and runs browser and restart tests separately under Xvfb.
- `npm run test:browser` runs the browser version in Electron’s Chromium at 1280px and 390px with isolated storage. It checks logging, reload, history and recovery. It requires Electron and a display.
- Smoke test (uses a throwaway folder, never your real data):
  `WORKOUT_DATA_DIR=/tmp/wt-test SMOKE_PHASE=write npm run smoke`, then the same with `SMOKE_PHASE=read`.

## Android app (Capacitor)

The phone app is the same web app wrapped with Capacitor. Data stays on the phone (no account/sync);
move data between devices with **Settings → Export backup / Import backup**.

Build the APK (uses the portable Java + Android SDK in `~/code/Android`):

```bash
export JAVA_HOME=~/code/Android/jdk ANDROID_HOME=~/code/Android/Sdk
npm run android:build
```

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk` (a copy is placed in `~/workout-tracker-android.apk`).
Copy it to the phone, open it and allow "install unknown apps" for your file manager or browser.
Future builds are signed with the same debug key (`~/.android/debug.keystore`), so they install as updates and keep your data —
don't delete that file.

**Home-screen widget** (`CalendarWidgetProvider.java`): this month with workout days highlighted in the app's blue accent, today outlined,
and a streak line ("🔥 N-week streak · N workouts this week"). Long-press the home screen → Widgets → Rise. A 2×2 version ("Workout calendar (small)") shows just the month, day numbers and workout days.
It reads `workouts.json`, redraws whenever the app saves (via the small `WidgetBridge` plugin) and every 30 minutes,
and follows the phone's light/dark theme. Tapping it opens the app.

Phone-only extras (`js/mobile.js`): data saved to the app's private storage, back button support,
a lock-screen workout notification (complete the set or skip the rest from it), "rest is over" notification,
Health Connect (workouts and body weight), haptics, backups shared through the Android share sheet,
and the screen stays on during a workout.

## Release checklist

- Keep the npm version, both root lockfile entries and Android `versionName` in sync. CI checks the shared release label.
  Increase Android `versionCode` for each new APK. OTA bundles use a separate UTC build timestamp.
- Before public distribution, follow [Android signing guidance](https://developer.android.com/studio/publish/app-signing).
  Back up the release keystore and recovery credentials securely, separately from the repository. Test recovery
  and a signed upgrade on a disposable device. Keep the OTA signing key separate.
- For a debug install moving to a different signing certificate, export the JSON backup off the phone first.
  Test restoring it in a clean profile and check workouts and photos. Only then uninstall the debug APK,
  install the release APK and import the verified backup.

## Publishing updates to the phone (no reinstall)

The Android app updates itself over the air from the `ota` branch of this repo
(https://github.com/fzkas/workout-tracker). After changing anything in `index.html`, `css/` or `js/`:

```bash
npm run release -- "what changed"
```

Updates are signed. Once, before the first release, make the signing key:

```bash
npm run ota-key
```

It saves the private key to `~/.config/workout-tracker/ota-signing-key.pem` (never commit it; back it up) and writes
the public key into `js/ota.js` (commit that). The phone refuses any update that isn't signed with this key, so
someone who can push to the `ota` branch still can't change the app. Lose the key and you need a new one plus one
APK install.

The phone checks when the app opens or comes back to the foreground (at most hourly; **Settings → Check for updates**
forces it), downloads and verifies the new files, and switches to them the next time you leave the app.
An update that fails to start is rolled back automatically; **Settings → Use installed version** goes back by hand.

Native changes (widgets, permissions, Capacitor plugins) still need a new APK: bump `versionCode` in
`android/app/build.gradle`, run `npm run android:build`, and install it once. Each update records the
`versionCode` it needs, so older APKs never receive updates they can't run.

## Run it in a browser

Serve this folder over HTTP. Browsers block native module imports when opening `index.html` directly from disk.

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Visit http://localhost:8765. Keep using the same address and port to access your saved browser data.

## Features

- **Workouts** — unlimited templates, 380 built-in exercises (+ custom ones), filter by equipment and muscle.
  Per exercise: sets with target weight / reps, set types (normal, warm-up, drop set, to failure),
  supersets (link with next), rest time and notes. Hold an exercise to drag it into a new order;
  swipe a set left to delete it.
- **Programs** — multi-week plans that rotate your routines, with an optional deload week.
- **Live workout** — duration clock, running total volume and set count, previous performance per set,
  progression suggestions, warm-up sets, plate calculator, automatic rest timer (skipped mid-superset and before
  drop sets), timer & stopwatch, PR celebration.
- **Dashboard** — calendar with workout days in blue, weekly/monthly tiles, streak, quick start, recovery map.
- **Statistics** — sets per body group, muscle distribution (radar + donut), front/back body heat map,
  sets per muscle, main exercises with best set and estimated 1RM, weekly volume and frequency.
- **Monthly report** — summary, comparison with the previous month, PRs, highlights, measurement changes; printable.
- **Measurements** — weight, height, body fat, neck, shoulders, chest, waist, hips, biceps, forearms, thighs, calves;
  BMI, charts and progress photos (side-by-side compare).
- **History** — every session with edit, repeat, save-as-workout and delete (with Undo).
- **Import / export** — CSV import from Strong, Hevy or this app; CSV export; full JSON backups (photos included).
- **Units** — kg or lb (switching converts every stored weight), cm or in.

## Data

In the desktop app data lives in the JSON file above. In a browser it is stored in `localStorage` (per browser, per address).
To move data between them, export a backup in one and import it in the other. Use **Settings → Export backup**
regularly; **Import backup** restores it. **Settings → Load sample data** fills in ~12 weeks of example data to explore.

Safety nets:
- Before **Import backup**, **Delete all data**, **CSV import** and switching the weight unit, the app keeps a *safety copy* of your data
  (desktop: `workouts.before-change.json`; phone: app storage; browser: localStorage). The toast after the action has
  **Undo**, and **Settings → Safety copy → Restore** brings it back later (restoring swaps, so it can be undone too).
  Only the latest copy is kept. Progress photos stay on the device until neither your data nor the safety copy lists them.
- Deleting a logged workout, a routine or a program also shows **Undo** (just that item comes back).
- If the saved data can't be read (damaged file, or saved by a newer version), the app shows a recovery screen and
  saves nothing until you choose: save a copy of the data, restore a backup, or start fresh. Starting fresh or restoring
  keeps the unreadable data as `workouts.unreadable-<time>.json` (browser: a localStorage key).
  On the phone, saves go to a temporary file that replaces `workouts.json` only once it is complete, and the recovery
  screen also offers the last saved copy (kept in app memory) and `workouts.bak.json` (the data from the last start that read fine).

Muscle set counting: a working set counts 1 for each primary muscle and ½ for each secondary muscle; warm-ups are excluded.

## File handling

- JSON imports accept files up to 128 MiB with up to 80 MiB of decoded photos. Larger archives can still
  be exported with a warning. Keep the original device data until a restore has been verified.
- Rise CSV files mark escaped spreadsheet text with `rise_text_encoding`. Import the original CSV for
  a round trip. Use JSON for a full backup including photos.
