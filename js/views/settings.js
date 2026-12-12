import { MAX_BACKUP_BYTES, checkPhotoBudget } from '../backup-limits.js';
import { App, Views } from '../app.js';
import { H } from '../calc.js';
import { Store } from '../store.js';
import { Photos } from '../photos.js';
import { UI } from '../ui.js';
import { Glass } from '../glass.js';
import { DataIO } from '../dataio.js';
import { ItemOps } from './workouts.js';
import { integrations } from '../integrations.js';

const icon = UI.icon;

/** "Safety copy from <date>, before <reason> [Restore]", once one exists. */
async function showSafetyCopy() {
  const el = document.querySelector('[data-safety]');
  if (!el) return;
  const snap = await Store.loadSnapshot().catch(() => null);
  if (!snap) return;
  el.innerHTML = `<div><b>Safety copy</b><small>Your data from ${H.esc(H.fmtDate(snap.at))} ${H.esc(H.fmtTime(snap.at))}, before ${H.esc(DataIO.reasonText(snap.reason))}</small></div>
    <button class="btn ghost" data-act="restore-safety">Restore</button>`;
  el.hidden = false;
}

async function hcStatus() {
  const el = document.querySelector('[data-hc-status]');
  if (!el) return;
  try {
    const st = await integrations.HealthSync.status();
    el.textContent = !st.available ? (st.updateRequired ? 'Health Connect needs an update from the Play Store.' : 'Health Connect is not available on this phone.') : st.granted ? '✓ Connected' : 'Not connected yet — tap Connect and allow access.';
    const btn = document.querySelector('[data-act=hc-connect]');
    if (btn && st.granted) btn.textContent = 'Permissions';
  } catch (e) { el.textContent = 'Health Connect unavailable'; }
}

Views.settings = {
  mount() { if (integrations.HealthSync) hcStatus(); showSafetyCopy(); },
  title: 'Settings',
  render() {
    const s = Store.data.settings;
    const d = Store.data;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(s[key]) === String(v) ? 'on' : ''}" data-act="set-setting" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    return `<header class="page-head"><div><h1>Settings</h1></div></header>
      <div class="grid-2">
        <div class="card stack">
          <h2>Preferences</h2>
          <div class="setting"><div><b>Weight unit</b><small>Lifts and body weight</small></div>${seg('unit', [['kg', 'kg'], ['lb', 'lb']])}</div>
          <div class="setting"><div><b>Length unit</b><small>Height and circumferences</small></div>${seg('length', [['cm', 'cm'], ['in', 'in']])}</div>
          <div class="setting"><div><b>Default rest</b><small>For newly added exercises</small></div>
            <select data-ch="set-rest">${ItemOps.REST_OPTIONS.map(v => `<option value="${v}" ${+s.defaultRest === v ? 'selected' : ''}>${ItemOps.restLabel(v)}</option>`).join('')}</select></div>
          <div class="setting"><div><b>Theme</b></div>${seg('theme', [['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light']])}</div>
          <div class="setting"><div><b>Timer sound</b><small>Beep + vibrate when rest ends</small></div>${seg('sound', [['true', 'On'], ['false', 'Off']])}</div>
          <p class="muted small">Changing units relabels values; it doesn’t convert numbers you already logged.</p>
        </div>
        <div class="card stack">
          <h2>Training</h2>
          <div class="setting"><div><b>Progression suggestions</b><small>Suggest the next weight or reps from your last session</small></div>${seg('progression', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="setting"><div><b>Weight step</b><small>For suggestions, warm-ups and the ± buttons</small></div>
            <input class="num-input" inputmode="decimal" data-ch="set-num" data-k="increment" value="${H.esc(s.increment || '')}" placeholder="${s.unit === 'lb' ? '5' : '2.5'}"></div>
          <div class="setting"><div><b>Bar weight</b><small>Used by the plate calculator</small></div>
            <input class="num-input" inputmode="decimal" data-ch="set-num" data-k="barWeight" value="${H.esc(s.barWeight || '')}" placeholder="${s.unit === 'lb' ? '45' : '20'}"></div>
          <div class="setting"><div><b>Weekly sets per muscle</b><small>Target range shown in Statistics</small></div>
            <span class="row gap-s"><input class="num-input" inputmode="numeric" data-ch="set-num" data-k="volMin" value="${s.volMin}">–<input class="num-input" inputmode="numeric" data-ch="set-num" data-k="volMax" value="${s.volMax}"></span></div>
          <div class="setting"><div><b>Set complete sound</b><small>A soft chime when you tick off a set (a fanfare for PRs)</small></div>${seg('setSound', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="setting"><div><b>Vibration</b><small>On set complete, PRs and timer end</small></div>${seg('haptics', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="row gap-s wrap"><button class="btn ghost" data-act="open-plates">${UI.icon('plates')} Plate calculator</button></div>
        </div>
        <div class="card stack">
          <h2>Recovery</h2>
          <div class="setting"><div><b>Realistic recovery curve</b><small>Fast at first, then slower. Off: straight 72 h fade</small></div>${seg('fatigueCurve', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="setting"><div><b>New exercises count more</b><small>Not done in 4 weeks: more fatigue, slower recovery</small></div>${seg('fatigueNovelty', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="setting"><div><b>Slower recovery after stretch work</b><small>RDLs, deep squats, lunges, flyes: 25% longer</small></div>${seg('fatigueStretch', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="setting"><div><b>Show time until ready</b><small>On the Dashboard's recovery map</small></div>${seg('fatigueReadyTime', [['true', 'On'], ['false', 'Off']])}</div>
        </div>
        ${integrations.HealthSync ? `<div class="card stack" data-hc-card>
          <h2>Health Connect</h2>
          <p class="muted small" data-hc-status>Checking…</p>
          <div class="setting"><div><b>Save workouts</b><small>Adds each finished workout as strength training</small></div>${seg('hcWorkouts', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="setting"><div><b>Save body weight</b><small>When you log a weight measurement</small></div>${seg('hcWeight', [['true', 'On'], ['false', 'Off']])}</div>
          <div class="row gap-s wrap"><button class="btn primary" data-act="hc-connect">Connect</button><button class="btn ghost" data-act="hc-import">Import weight history</button></div>
        </div>` : ''}
        <div class="card stack">
          <h2>Your data</h2>
          <p class="muted">${Store.desktop ? (Store.desktop.platform === 'android' ? 'Everything is saved on this phone' : 'Everything is saved to a file on this computer') : 'Everything is stored locally in this browser'} (${d.workouts.length} workouts, ${d.sessions.length} logged sessions, ${d.measurements.length} measurements, ${d.customExercises.length} custom exercises). Export a backup regularly.</p>
          ${Store.desktop ? `<p class="small"><span class="muted">Data file:</span> <code class="path">${H.esc(Store.desktop.dataPath)}</code></p>` : ''}
          <div class="row gap-s wrap">
            ${Store.desktop && Store.desktop.openDataFolder ? '<button class="btn ghost" data-act="open-data-folder">Open data folder</button>' : ''}
            <button class="btn primary" data-act="export">Export backup (.json)</button>
            <label class="btn ghost file-btn">Import backup<input type="file" accept="application/json,.json" data-ch="import" hidden></label>
          </div>
          <div class="setting" data-safety hidden></div>
          <h3 class="sub">Other apps</h3>
          <p class="muted small">Bring your history over from Strong or Hevy (their CSV export), or export yours as CSV for spreadsheets.</p>
          <div class="row gap-s wrap">
            <label class="btn ghost file-btn">Import Strong / Hevy CSV<input type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" data-ch="import-csv" hidden></label>
            <button class="btn ghost" data-act="export-csv">Export CSV</button>
          </div>
          ${integrations.OTA ? `<hr>
          <h3 class="sub">App updates</h3>
          <p class="muted small">Build ${H.esc(String(integrations.OTA.current()))}. Updates download automatically and install when you leave the app.</p>
          <div class="row gap-s wrap">
            <button class="btn ghost" data-act="ota-check">Check for updates</button>
            <button class="btn ghost" data-act="ota-reset">Use installed version</button>
          </div>` : ''}
          ${Glass ? `<hr>
          <h3 class="sub">Glass speed test</h3>
          <p class="muted small">Scrolls this page for a few seconds with and without the glass effects and shows how smooth each one was.</p>
          <div class="row gap-s wrap"><button class="btn ghost" data-act="glass-bench">Run speed test</button></div>` : ''}
          <hr>
          <h3 class="sub">Try it out</h3>
          <p class="muted small">Loads 3 example workouts and ~12 weeks of logged sessions and measurements so you can explore the dashboard, statistics and reports.</p>
          <div class="row gap-s wrap">
            <button class="btn ghost" data-act="sample">Load sample data</button>
            <button class="btn danger" data-act="reset">Delete all data</button>
          </div>
        </div>
      </div>`;
  },
};

App.on({
  'open-plates': () => UI.plateModal(''),
  'hc-connect': async () => {
    try { const r = await integrations.HealthSync.connect(); UI.toast(r.granted ? 'Health Connect connected' : 'Permissions not granted'); if (r.granted) { Store.data.settings.hcWorkouts = true; Store.data.settings.hcWeight = true; Store.save(); App.refresh(); } }
    catch (e) { UI.toast(e.message || 'Could not open Health Connect'); }
    hcStatus();
  },
  'hc-import': async () => {
    try { const n = await integrations.HealthSync.importWeights(); UI.toast(n ? `Imported ${n} weight entries` : 'No new weight entries'); App.refresh(); }
    catch (e) { UI.toast(e.message || 'Import failed — connect first'); }
  },
  'export-csv': () => {
    const name = `workout-tracker-${H.dayKey(new Date())}.csv`, text = DataIO.exportCSV();
    if (Store.desktop && Store.desktop.shareFile) { Store.desktop.shareFile(name, text, 'text/csv'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  },
  'ota-check': async el => {
    el.disabled = true; el.textContent = 'Checking…';
    const st = await integrations.OTA.check({ force: true });
    el.disabled = false; el.textContent = 'Check for updates';
    if (st === 'ready') {
      if (await UI.confirm(`Update ${integrations.OTA.ready.version} is downloaded.${integrations.OTA.ready.notes ? ' ' + integrations.OTA.ready.notes : ''} Install it now? The app reloads; your data is kept.`, { ok: 'Install now', title: 'Update ready' })) integrations.OTA.apply();
    } else {
      UI.toast({ 'up-to-date': 'You have the latest version', offline: 'Could not reach the update server', 'needs-apk': 'This update needs a new APK install', error: 'Update failed — try again later', unsigned: 'Update refused: it is not signed with your release key', busy: 'Already checking…' }[st] || st);
    }
  },
  'glass-bench': async el => {
    el.disabled = true; el.textContent = 'Measuring… (don\'t touch the screen)';
    let r;
    try { r = await Glass.bench(); } finally { el.disabled = false; el.textContent = 'Run speed test'; }
    const names = { lens: 'Lens + blur', blur: 'Blur only', none: 'No glass' };
    const rows = Object.keys(r).map(k => `<tr><td>${names[k]}</td><td>${r[k].avg ? Math.round(1000 / r[k].avg) : 0}</td><td>${r[k].p95}</td><td>${Math.round(r[k].slow * 100)}%</td></tr>`).join('');
    UI.modal({
      title: 'Glass speed test',
      body: `<table class="bench-table"><thead><tr><th></th><th>FPS</th><th>Slowest 5% (ms)</th><th>Slow frames</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="muted small">Smooth is about 60 FPS (or your screen's rate) with few slow frames (over 25 ms). If the glass rows are much worse than "No glass", the effect costs too much on this device.</p>`,
    });
  },
  'ota-reset': async () => {
    if (await UI.confirm('Go back to the version that came with the installed APK? Your data is kept.', { ok: 'Reset' })) integrations.OTA.resetToBuiltIn();
  },
  'open-data-folder': () => Store.desktop && Store.desktop.openDataFolder(),
  'restore-safety': async () => {
    const snap = await Store.loadSnapshot();
    if (!snap) return;
    if (!(await UI.confirm(`Replace your current data with the safety copy from ${H.fmtDate(snap.at)} ${H.fmtTime(snap.at)} (taken before ${DataIO.reasonText(snap.reason)})? Your current data becomes the new safety copy, so you can switch back.`, { ok: 'Restore', title: 'Restore safety copy?' }))) return;
    DataIO.restoreSafetyCopy();
  },
  'set-setting': async el => {
    let v = el.dataset.v;
    if (v === 'true' || v === 'false') v = v === 'true';
    const from = Store.data.settings.unit;
    if (el.dataset.k === 'unit' && v !== from) {
      const d = Store.data;
      const has = d.sessions.length || d.workouts.length || d.measurements.length || d.active;
      if (has) {
        const ex = `${H.fmtNum(100)} ${from} becomes ${H.fmtNum(H.convertWeight(100, from, v), 2)} ${v}`;
        if (!(await UI.confirm(`All your weights (history, routines, body weight) will be converted to ${v}: ${ex}.`, { ok: `Convert to ${v}`, title: `Switch to ${v}?` }))) return;
        if (!(await DataIO.safetyCopy('unit'))) return;
      }
      H.convertWeights(d, from, v);
      Store.save();
      App.refresh();
      if (has) UI.toast(`Weights converted to ${v}`, { action: 'Undo', onAction: DataIO.restoreSafetyCopy });
      return;
    }
    Store.data.settings[el.dataset.k] = v;
    Store.save();
    App.applyTheme();
    App.refresh();
  },
  export: async () => {
    if (Store.desktop) { Store.desktop.exportBackup(); return; }
    const blob = new Blob([await DataIO.backupText()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `workout-tracker-backup-${H.dayKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  },
  sample: async () => {
    const has = Store.data.sessions.length || Store.data.workouts.length;
    if (!(await UI.confirm(has ? 'Sample workouts and sessions will be added alongside your existing data. Continue?' : 'Load example workouts, sessions and measurements?', { ok: 'Load sample data', title: 'Sample data' }))) return;
    Sample.load();
    UI.toast('Sample data loaded');
    App.go('');
  },
  reset: async () => {
    if (!(await UI.confirm('This deletes all workouts, history, measurements, progress photos and custom exercises. A safety copy is kept on this device until the next import or delete; export a backup too if you might need it.', { ok: 'Delete everything', danger: true, title: 'Delete all data?' }))) return;
    if (!(await DataIO.safetyCopy('reset'))) return;
    UI.Timer.stop();
    Store.reset();
    App.applyTheme();
    UI.toast('All data deleted', { action: 'Undo', onAction: DataIO.restoreSafetyCopy });
    App.go('');
  },
});
App.onChange({
  'import-csv': el => { const f = el.files[0]; el.value = ''; if (f) DataIO.importFile(f).catch(e => UI.toast('Import failed: ' + (e.message || e))); },
  'set-num': el => {
    const k = el.dataset.k, r = H.checkSetting(k, el.value, Store.data.settings);
    if (r.error) { UI.toast(r.error); el.value = Store.data.settings[k]; return; }
    Store.data.settings[k] = r.value; el.value = r.value; Store.save(); UI.toast('Saved');
  },
  'set-rest': el => { Store.data.settings.defaultRest = +el.value; Store.save(); },
  import: el => {
    const file = el.files[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      el.value = '';
      UI.toast('Backup exceeds the 128 MiB import limit');
      return;
    }
    const r = new FileReader();
    r.onerror = () => UI.toast('Could not read the backup file');
    r.onload = async () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.sessions) || !Array.isArray(d.workouts)) throw new Error('Not a backup file');
        const { photoData, ...data } = d;
        checkPhotoBudget(photoData);
        Store.validate(data);
        if (!(await UI.confirm(`Replace current data with this backup (${d.workouts.length} workouts, ${d.sessions.length} sessions)?`, { ok: 'Import', danger: true }))) return;
        const recovering = !!Store.loadError;
        if (recovering) {
          // restoring after the saved data couldn't be read: keep the unreadable data aside, no safety copy of empty data
          try { await Store.preserveUnreadable(); }
          catch (e) {
            if (!(await UI.confirm(`Couldn't keep a copy of the unreadable data (${e.message}). Use “Save a copy” first. Import anyway?`, { ok: 'Import anyway', danger: true, title: 'No copy kept' }))) return;
          }
        } else if (!(await DataIO.safetyCopy('import'))) return;
        // images first: if one is damaged, nothing has been replaced yet
        await Photos.importData(photoData, data.photos);
        if (recovering) await Store.clearLoadError({ force: true });
        Store.replace(data);
        App.applyTheme();
        UI.toast('Backup imported', recovering ? {} : { action: 'Undo', onAction: DataIO.restoreSafetyCopy });
        App.go('');
      } catch (e) {
        UI.toast('Could not read that file: ' + e.message);
      }
    };
    r.readAsText(file);
    el.value = '';
  },
});

/* ---------- sample data generator ---------- */
const Sample = {
  load() {
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pick = arr => arr[Math.floor(rnd() * arr.length)];
    const T = (name, items) => ({ id: H.uid(), name, notes: '', created: Date.now(), items: items.map(([exId, sets, reps, rest, group, drop]) => ({
      uid: H.uid(), exId, group: group || null, rest, note: '',
      sets: Array.from({ length: sets }, () => ({ type: 'N', reps, weight: '', rir: '2' })).concat(drop ? [{ type: 'D', reps: '10', weight: '', rir: '0' }] : []),
    })) });
    const push = T('Push Day', [
      ['bench-press-barbell', 4, '6-8', 150], ['incline-bench-press-dumbbell', 3, '8-10', 120], ['overhead-press-barbell', 3, '6-8', 120],
      ['lateral-raise-dumbbell', 3, '12-15', 60, 'ssA', true], ['triceps-pushdown-cable', 3, '10-12', 60, 'ssA'], ['chest-fly-cable', 3, '12-15', 60],
    ]);
    const pull = T('Pull Day', [
      ['deadlift-barbell', 3, '5', 180], ['pull-up', 3, '6-10', 120], ['bent-over-row-barbell', 3, '8-10', 120],
      ['lat-pulldown-cable', 3, '10-12', 90], ['face-pull-cable', 3, '15', 60, 'ssB'], ['bicep-curl-ez-bar', 3, '10-12', 60, 'ssB'], ['hammer-curl-dumbbell', 2, '12', 60],
    ]);
    const legs = T('Leg Day', [
      ['squat-barbell', 4, '5-8', 180], ['romanian-deadlift-barbell', 3, '8-10', 120], ['leg-press-machine', 3, '10-12', 120, null, true],
      ['lying-leg-curl-machine', 3, '10-12', 75], ['standing-calf-raise-machine', 4, '12-15', 60], ['hanging-leg-raise', 3, '12', 60],
    ]);
    const base = {
      'bench-press-barbell': 80, 'incline-bench-press-dumbbell': 30, 'overhead-press-barbell': 50, 'lateral-raise-dumbbell': 10, 'triceps-pushdown-cable': 30, 'chest-fly-cable': 15,
      'deadlift-barbell': 140, 'pull-up': 0, 'bent-over-row-barbell': 70, 'lat-pulldown-cable': 65, 'face-pull-cable': 25, 'bicep-curl-ez-bar': 32.5, 'hammer-curl-dumbbell': 16,
      'squat-barbell': 110, 'romanian-deadlift-barbell': 100, 'leg-press-machine': 200, 'lying-leg-curl-machine': 45, 'standing-calf-raise-machine': 80, 'hanging-leg-raise': 0,
    };
    const templates = [push, pull, legs];
    const sessions = [];
    const today = H.startOfDay(new Date());
    const startDay = H.addDays(H.startOfWeek(today), -7 * 12);
    let rot = 0;
    for (let d = new Date(startDay); d < today; d = H.addDays(d, 1)) {
      const wd = (d.getDay() + 6) % 7;
      if (![0, 2, 4, 5].includes(wd)) continue;
      if (wd === 5 && rnd() < 0.6) continue;
      if (rnd() < 0.12) continue; // missed day
      const weekIdx = Math.floor((d - startDay) / (7 * 864e5));
      const t = templates[rot++ % 3];
      const start = new Date(d); start.setHours(pick([7, 17, 18, 19]), Math.floor(rnd() * 50), 0, 0);
      let clock = +start;
      const items = t.items.map(it => {
        const bw = base[it.exId] || 0;
        const w0 = bw * (1 + weekIdx * 0.012);
        const round = v => (v ? Math.round(v / 2.5) * 2.5 : '');
        const [lo, hi] = it.sets[0].reps.split('-').map(Number);
        return {
          uid: H.uid(), exId: it.exId, group: it.group, rest: it.rest, note: '',
          sets: it.sets.map((s, j) => {
            clock += (it.rest + 40) * 1000;
            const reps = s.type === 'D' ? 10 : Math.max(1, Math.round((hi || lo) - rnd() * ((hi || lo) - lo) - (j > 1 ? rnd() * 1.5 : 0)));
            const w = s.type === 'D' ? round(w0 * 0.7) : round(w0);
            return { uid: H.uid(), type: s.type, weight: String(w), reps: String(reps), rir: String(s.type === 'D' ? 0 : Math.floor(rnd() * 3.5)), done: true, at: clock };
          }),
        };
      });
      sessions.push({ id: H.uid(), name: t.name, workoutId: t.id, start: +start, end: clock + 120000, notes: '', items });
    }
    const measurements = [];
    for (let w = 0; w <= 12; w++) {
      const d = H.addDays(startDay, w * 7 + 6);
      if (d > today) break;
      const m = { id: H.uid(), date: H.dayKey(d), weight: +(82.4 - w * 0.18 + (rnd() - 0.5) * 0.6).toFixed(1), waist: +(86 - w * 0.15).toFixed(1), bicepL: +(37 + w * 0.05).toFixed(1), bicepR: +(37.3 + w * 0.05).toFixed(1) };
      if (w === 0) Object.assign(m, { height: 181, bodyFat: 17, chest: 104, shoulders: 120, neck: 39, hips: 98, thighL: 59, thighR: 59.5, calfL: 38, calfR: 38, forearmL: 30, forearmR: 30.5 });
      if (w % 4 === 0 && w) Object.assign(m, { bodyFat: +(17 - w * 0.12).toFixed(1), chest: +(104 + w * 0.08).toFixed(1), thighL: +(59 + w * 0.05).toFixed(1), thighR: +(59.5 + w * 0.05).toFixed(1) });
      measurements.push(m);
    }
    // keep supersets consistent with ItemOps grouping ids
    templates.forEach(t => ItemOps.normalize(t.items));
    Store.data.workouts.push(...templates);
    Store.data.sessions.push(...sessions);
    Store.data.measurements.push(...measurements);
    Store.save();
  },
};
export { Sample };
