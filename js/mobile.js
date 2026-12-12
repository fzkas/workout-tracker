import { nextSet } from './session.js';
import { App, Views } from './app.js';
import { H } from './calc.js';
import { Store } from './store.js';
import { UI } from './ui.js';
import { DataIO } from './dataio.js';
import { ItemOps } from './views/workouts.js';
import { integrations } from './integrations.js';

/* Android (Capacitor) integration. Does nothing in a normal browser or in the Electron desktop app.
 * - data is saved to workouts.json in the app's private storage (mirrored to localStorage)
 * - hardware back button closes popups / goes back
 * - rest-timer notification when the app is in the background or the screen is off
 * - backups are shared through the Android share sheet
 * - the screen stays on while a workout is open
 */
function install() {
  const C = window.Capacitor;
  if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform() || !window.capacitorExports) return;

  const reg = window.capacitorExports.registerPlugin;
  const Filesystem = reg('Filesystem');
  const AppPlugin = reg('App');
  const Share = reg('Share');
  const LN = reg('LocalNotifications');
  const SystemBars = window.capacitorExports.SystemBars || reg('SystemBars'); // core already registers it

  document.documentElement.classList.add('is-native');

  const FILE = 'workouts.json';
  const TMP = FILE + '.tmp';
  const BAK = 'workouts.bak.json'; // the last data that loaded fine (Store.init → saveBackup)
  const KEY = 'workout-tracker-v1';
  let chain = Promise.resolve();
  const WidgetBridge = reg('WidgetBridge'); // native: redraws the home-screen calendar widget
  let widgetTimer = null;
  const refreshWidget = () => { clearTimeout(widgetTimer); widgetTimer = setTimeout(() => WidgetBridge.refresh().catch(() => {}), 400); };
  // Capacitor's writeFile empties the file before writing, so the app being killed mid-write would leave it cut off.
  // Write a temporary file and rename it into place instead. (Capacitor's rename deletes the old file first;
  // load() picks up the finished temporary file if the app is killed between the two steps.)
  async function safeWrite(path, text) {
    await Filesystem.writeFile({ path: path + '.tmp', data: text, directory: 'DATA', encoding: 'utf8' });
    await Filesystem.rename({ from: path + '.tmp', to: path, directory: 'DATA', toDirectory: 'DATA' });
  }
  const writeFile = text => {
    chain = chain.catch(() => {}).then(() => safeWrite(FILE, text));
    chain.then(refreshWidget, () => {});
    return chain;
  };
  const mirror = text => { try { localStorage.setItem(KEY, text); } catch (e) { /* full */ } };

  // Same shape as the Electron preload API, so Store uses it automatically.
  Store.useDesktop({
    platform: 'android',
    dataPath: 'Phone app storage › workouts.json',
    // A file that exists but can't be read throws, so Store never mistakes it for a first launch and saves over it.
    async load() {
      let names = null;
      try {
        const { files } = await Filesystem.readdir({ path: '', directory: 'DATA' });
        names = files.map(f => (typeof f === 'string' ? f : f.name));
      } catch (e) { /* can't list: try reading anyway */ }
      // killed after the old file was deleted but before the rename: the temporary file is complete
      const path = !names || names.includes(FILE) ? FILE : names.includes(TMP) ? TMP : null;
      if (path) {
        try {
          const r = await Filesystem.readFile({ path, directory: 'DATA', encoding: 'utf8' });
          if (typeof r?.data !== 'string') throw new Error('Missing file contents');
          return r.data;
        } catch (e) {
          throw new Error(`could not open ${path}: ${(e && e.message) || e}`);
        }
      }
      // no file yet (first launch, or a build that only saved to localStorage)
      return localStorage.getItem(KEY);
    },
    save(text) { mirror(text); return writeFile(text); },
    saveSync(text) { mirror(text); writeFile(text); return true; },
    keepAside: text => Filesystem.writeFile({ path: `workouts.unreadable-${Date.now()}.json`, data: text, directory: 'DATA', encoding: 'utf8' }),
    saveSnapshot: text => safeWrite('workouts.before-change.json', text),
    /** Keep `text` (data that just loaded fine) as the last-good copy. */
    saveBackup: text => safeWrite(BAK, text),
    /** Copies the recovery screen can offer when workouts.json can't be read: the localStorage mirror (written
     *  before every save, so usually the newest) and the last-good copy. Store checks each one before offering it. */
    async loadBackups() {
      const out = [];
      try { const t = localStorage.getItem(KEY); if (t) out.push({ kind: 'memory', text: t }); } catch (e) { /* blocked */ }
      try {
        const r = await Filesystem.readFile({ path: BAK, directory: 'DATA', encoding: 'utf8' });
        if (r && r.data) out.push({ kind: 'bak', text: r.data });
      } catch (e) { console.warn(`no ${BAK} to offer`, e); }
      return out;
    },
    async loadSnapshot() {
      const path = 'workouts.before-change.json';
      const { files } = await Filesystem.readdir({ path: '', directory: 'DATA' });
      if (!files.some(f => (typeof f === 'string' ? f : f.name) === path)) return null;
      const result = await Filesystem.readFile({ path, directory: 'DATA', encoding: 'utf8' });
      if (typeof result.data !== 'string') throw new Error('Missing safety copy contents');
      return result.data;
    },
    async shareFile(name, text, mime) {
      try {
        const r = await Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
        await Share.share({ title: name, files: [r.uri], dialogTitle: 'Save or send' });
      } catch (e) { if (!/cancel/i.test(String(e && e.message))) UI.toast('Could not share: ' + (e.message || e)); }
    },
    async exportBackup() {
      try {
        const name = `workout-tracker-backup-${H.dayKey(new Date())}.json`;
        const r = await Filesystem.writeFile({ path: name, data: await DataIO.backupText(), directory: 'CACHE', encoding: 'utf8' });
        await Share.share({ title: 'Rise backup', text: 'Rise backup', files: [r.uri], dialogTitle: 'Save or send your backup' });
      } catch (e) {
        if (!/cancel/i.test(String(e && e.message))) UI.toast('Could not export: ' + (e.message || e));
      }
    },
  });

  /* ---------- rest timer notifications ---------- */
  const NOTIF_ID = 4242;
  let permAsked = false;
  async function ensurePermission() {
    if (permAsked) return;
    permAsked = true;
    try {
      const p = await LN.checkPermissions();
      if (p.display !== 'granted') await LN.requestPermissions();
      await LN.createChannel({ id: 'rest', name: 'Rest timer', description: 'Tells you when your rest is over', importance: 5, visibility: 1, vibration: true });
    } catch (e) { console.warn('notifications unavailable', e); }
  }
  async function scheduleRestNotification() {
    const T = UI.Timer;
    if (!T.end || T.paused || T.end - Date.now() < 1500) return;
    const timer = T.label === 'Timer';
    try {
      await LN.schedule({ notifications: [{
        id: NOTIF_ID, channelId: 'rest',
        title: timer ? 'Timer finished' : 'Rest is over 💪',
        body: timer ? 'Your countdown has ended.' : `${T.label.replace(/^Rest · /, '')} — time for the next set.`,
        schedule: { at: new Date(T.end), allowWhileIdle: true },
        smallIcon: 'ic_stat_dumbbell', iconColor: '#4a86f7',
      }] });
    } catch (e) { console.warn('schedule failed', e); }
  }
  const cancelRestNotification = () => LN.cancel({ notifications: [{ id: NOTIF_ID }] }).catch(() => {});

  /* ---------- keep the screen on during a workout ---------- */
  let wakeLock = null;
  async function updateWakeLock() {
    const want = !!Store.data.active && !document.hidden;
    try {
      if (want && !wakeLock && navigator.wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!want && wakeLock) {
        await wakeLock.release();
        wakeLock = null;
      }
    } catch (e) { wakeLock = null; }
  }

  function applyBarStyle() {
    const t = Store.data.settings.theme;
    const dark = t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    SystemBars.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
  }

  /* ---------- ongoing workout notification (lock screen) ---------- */
  const has = n => C.isPluginAvailable && C.isPluginAvailable(n);
  const WN = has('WorkoutNotification') ? reg('WorkoutNotification') : { show: async () => {}, hide: async () => {}, addListener: () => {} };
  let lastPayload = '';
  function describeNext(sess) {
    const nx = nextSet(sess);
    if (!nx) return { title: 'All sets done 💪', text: 'Open the app to finish your workout', canComplete: false };
    const it = sess.items[nx.i], x = it.sets[nx.j], e = H.ex(it.exId), t = H.exType(e);
    const label = ItemOps.setLabels(it.sets)[nx.j];
    const total = it.sets.filter(y => y.type !== 'W').length;
    const prev = H.lastSetsFor(it.exId, sess.id);
    const guess = { weight: x.weight || x.tw, reps: x.reps || (x.tr || '').split('-').pop(), time: x.time || x.tt, dist: x.dist || x.td };
    if (prev && !guess.reps && !guess.time && !guess.dist) { const p = prev.filter(y => (y.type === 'W') === (x.type === 'W'))[0]; if (p) Object.assign(guess, { weight: guess.weight || p.weight, reps: p.reps, time: p.time, dist: p.dist }); }
    const target = H.setFilled(guess, t) ? H.fmtSet(guess, e) : 'enter in the app';
    return { title: e.name, text: `${label === 'W' ? 'Warm-up' : label === 'D' ? 'Drop set' : `Set ${label} of ${total}`} · ${target}`, canComplete: H.setFilled(guess, t) };
  }
  function syncNotification() {
    const sess = Store.data.active;
    if (!sess) {
      if (lastPayload) { WN.hide().catch(() => {}); lastPayload = ''; }
      return;
    }
    const d = describeNext(sess);
    const T = UI.Timer;
    const payload = { ...d, sub: sess.name, startedAt: sess.start, restEnd: T.end && !T.paused && T.label !== 'Timer' ? Math.round(T.end) : 0 };
    const key = JSON.stringify(payload);
    if (key === lastPayload) return;
    lastPayload = key;
    WN.show(payload).catch(() => {});
  }

  /* ---------- Health Connect ---------- */
  const HC = has('HealthConnect') ? reg('HealthConnect') : null;
  const toKg = w => (Store.data.settings.unit === 'lb' ? w * 0.453592 : w);
  const fromKg = kg => Math.round((Store.data.settings.unit === 'lb' ? kg / 0.453592 : kg) * 10) / 10;
  if (HC) integrations.HealthSync = {
    status: () => HC.status(),
    connect: () => HC.connect(),
    async importWeights() {
      const { weights } = await HC.readWeights({ since: Date.now() - 365 * 864e5 });
      let added = 0;
      weights.filter(w => w.source !== 'app.workouttracker.android').forEach(w => {
        const date = H.dayKey(w.time);
        const m = Store.data.measurements.find(x => x.date === date);
        if (m) { if (m.weight == null) { m.weight = fromKg(w.kg); added++; } }
        else { Store.data.measurements.push({ id: H.uid(), date, weight: fromKg(w.kg) }); added++; }
      });
      Store.save();
      return added;
    },
  };
  document.addEventListener('workout-finished', e => {
    if (!HC || !Store.data.settings.hcWorkouts) return;
    const s = e.detail, st = H.sessionStats(s);
    HC.writeWorkout({ id: s.id, title: s.name, start: s.start, end: s.end, notes: `${st.sets} sets · ${H.fmtVol(st.volume)} · ${s.items.map(it => H.ex(it.exId).name).join(', ')}` })
      .catch(err => UI.toast('Health Connect: ' + (err.message || err)));
  });
  document.addEventListener('measurement-saved', e => {
    if (!HC || !Store.data.settings.hcWeight || e.detail.weight == null) return;
    HC.writeWeight({ kg: toKg(e.detail.weight), time: H.parseDay(e.detail.date).getTime() + 12 * 36e5 }).catch(() => {});
  });

  document.addEventListener('DOMContentLoaded', () => {
    // notification buttons: complete the next set / skip rest, even with the phone locked
    WN.addListener('action', ({ action }) => {
      const sess = Store.data.active;
      if (!sess) return;
      if (action === 'complete') {
        const nx = nextSet(sess);
        if (nx && Views.session.completeSet(sess, nx.i, nx.j)) { Store.save(); if (App.route.name === 'session') App.refresh(); }
      } else if (action === 'skipRest') UI.Timer.stop();
      lastPayload = '';
      syncNotification();
    });
    ['session-changed', 'workout-finished', 'hashchange'].forEach(ev => (ev === 'hashchange' ? window : document).addEventListener(ev, () => setTimeout(syncNotification, 50)));
    setInterval(syncNotification, 4000);

    // ask for notification permission the first time a timer starts (events from UI.Timer, js/ui.js)
    document.addEventListener('timer-started', () => { ensurePermission(); syncNotification(); });
    document.addEventListener('timer-stopped', () => { cancelRestNotification(); syncNotification(); });

    AppPlugin.addListener('pause', () => {
      if (Store.flushNow) Store.flushNow();
      scheduleRestNotification();
    });
    AppPlugin.addListener('resume', () => {
      cancelRestNotification();
      if (UI.Timer.end || UI.Timer.paused) UI.Timer.tick();
      updateWakeLock();
    });
    AppPlugin.addListener('backButton', ({ canGoBack }) => {
      if (document.querySelector('.modal-wrap')) { UI.closeModal(); return; }
      if (location.hash && location.hash !== '#/' && location.hash !== '#') {
        if (canGoBack) history.back(); else location.hash = '#/';
        return;
      }
      AppPlugin.minimizeApp().catch(() => AppPlugin.exitApp());
    });

    window.addEventListener('hashchange', updateWakeLock);
    document.addEventListener('visibilitychange', updateWakeLock);
    setTimeout(() => { updateWakeLock(); applyBarStyle(); }, 500);
    document.addEventListener('theme-applied', applyBarStyle); // from App.applyTheme (js/app.js)
  });
}

install();
