/* Android (Capacitor) integration. Does nothing in a normal browser or in the Electron desktop app.
 * - data is saved to workouts.json in the app's private storage (mirrored to localStorage)
 * - hardware back button closes popups / goes back
 * - rest-timer notification when the app is in the background or the screen is off
 * - backups are shared through the Android share sheet
 * - the screen stays on while a workout is open
 */
(function () {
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
  const KEY = 'workout-tracker-v1';
  let chain = Promise.resolve();
  const WidgetBridge = reg('WidgetBridge'); // native: redraws the home-screen calendar widget
  let widgetTimer = null;
  const refreshWidget = () => { clearTimeout(widgetTimer); widgetTimer = setTimeout(() => WidgetBridge.refresh().catch(() => {}), 400); };
  const writeFile = text => {
    chain = chain.catch(() => {}).then(() => Filesystem.writeFile({ path: FILE, data: text, directory: 'DATA', encoding: 'utf8' }));
    chain.then(refreshWidget, () => {});
    return chain;
  };
  const mirror = text => { try { localStorage.setItem(KEY, text); } catch (e) { /* full */ } };

  // Same shape as the Electron preload API, so Store uses it automatically.
  window.desktop = {
    platform: 'android',
    dataPath: 'Phone app storage › workouts.json',
    // A file that exists but can't be read throws, so Store never mistakes it for a first launch and saves over it.
    async load() {
      let exists = true;
      try {
        const { files } = await Filesystem.readdir({ path: '', directory: 'DATA' });
        exists = files.some(f => (typeof f === 'string' ? f : f.name) === FILE);
      } catch (e) { /* can't list: try reading anyway */ }
      if (exists) {
        try {
          const r = await Filesystem.readFile({ path: FILE, directory: 'DATA', encoding: 'utf8' });
          if (r && typeof r.data === 'string' && r.data) return r.data;
        } catch (e) {
          throw new Error(`could not open ${FILE}: ${(e && e.message) || e}`);
        }
      }
      // no file yet (first launch, or a build that only saved to localStorage)
      try { return localStorage.getItem(KEY); } catch (e) { return null; }
    },
    save(text) { mirror(text); return writeFile(text); },
    saveSync(text) { mirror(text); writeFile(text); return true; },
    keepAside: text => Filesystem.writeFile({ path: `workouts.unreadable-${Date.now()}.json`, data: text, directory: 'DATA', encoding: 'utf8' }),
    saveSnapshot: text => Filesystem.writeFile({ path: 'workouts.before-change.json', data: text, directory: 'DATA', encoding: 'utf8' }),
    async loadSnapshot() {
      try { return (await Filesystem.readFile({ path: 'workouts.before-change.json', directory: 'DATA', encoding: 'utf8' })).data || null; }
      catch (e) { return null; } // no safety copy yet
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
        const r = await Filesystem.writeFile({ path: name, data: JSON.stringify(Store.data, null, 2), directory: 'CACHE', encoding: 'utf8' });
        await Share.share({ title: 'Workout Tracker backup', text: 'Workout Tracker backup', files: [r.uri], dialogTitle: 'Save or send your backup' });
      } catch (e) {
        if (!/cancel/i.test(String(e && e.message))) UI.toast('Could not export: ' + (e.message || e));
      }
    },
  };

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
    const want = !!(window.Store && Store.data.active) && !document.hidden;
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
    const nx = Views.session.nextSet(sess);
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
  window.syncWorkoutNotification = syncNotification;

  /* ---------- Health Connect ---------- */
  const HC = has('HealthConnect') ? reg('HealthConnect') : null;
  const toKg = w => (Store.data.settings.unit === 'lb' ? w * 0.453592 : w);
  const fromKg = kg => Math.round((Store.data.settings.unit === 'lb' ? kg / 0.453592 : kg) * 10) / 10;
  if (HC) window.HealthSync = {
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
        const nx = Views.session.nextSet(sess);
        if (nx && Views.session.completeSet(sess, nx.i, nx.j)) { Store.save(); if (App.route.name === 'session') App.refresh(); }
      } else if (action === 'skipRest') UI.Timer.stop();
      lastPayload = '';
      syncNotification();
    });
    ['session-changed', 'workout-finished', 'hashchange'].forEach(ev => (ev === 'hashchange' ? window : document).addEventListener(ev, () => setTimeout(syncNotification, 50)));
    setInterval(syncNotification, 4000);

    // ask for notification permission the first time a timer starts
    const start = UI.Timer.start.bind(UI.Timer);
    UI.Timer.start = (sec, label) => { start(sec, label); ensurePermission(); syncNotification(); };
    const stop = UI.Timer.stop.bind(UI.Timer);
    UI.Timer.stop = () => { stop(); cancelRestNotification(); syncNotification(); };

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
    const applyTheme = App.applyTheme.bind(App);
    App.applyTheme = () => { applyTheme(); applyBarStyle(); };
  });
})();
