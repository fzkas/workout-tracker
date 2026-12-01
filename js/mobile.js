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
    async load() {
      try {
        const r = await Filesystem.readFile({ path: FILE, directory: 'DATA', encoding: 'utf8' });
        if (r && typeof r.data === 'string' && r.data) return r.data;
      } catch (e) { /* first launch: no file yet */ }
      try { return localStorage.getItem(KEY); } catch (e) { return null; }
    },
    save(text) { mirror(text); return writeFile(text); },
    saveSync(text) { mirror(text); writeFile(text); return true; },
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
        smallIcon: 'ic_stat_dumbbell', iconColor: '#22c55e',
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

  document.addEventListener('DOMContentLoaded', () => {
    // ask for notification permission the first time a timer starts
    const start = UI.Timer.start.bind(UI.Timer);
    UI.Timer.start = (sec, label) => { start(sec, label); ensurePermission(); };
    const stop = UI.Timer.stop.bind(UI.Timer);
    UI.Timer.stop = () => { stop(); cancelRestNotification(); };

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
