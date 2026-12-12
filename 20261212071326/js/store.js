/* Data store: schema, validation, loading and saving (the calculations are in js/calc.js).
 * Saved to a JSON file by the desktop and phone apps (window.desktop), to localStorage in a browser. */
(function () {
  const KEY = 'workout-tracker-v1';
  const SNAPSHOT_KEY = KEY + '.before-change';

  // Data schema version. To change the shape of saved data: bump SCHEMA and add MIGRATIONS[old] = d => newShape.
  // Data from a newer version is refused (never saved over), so an older app can't damage it.
  const SCHEMA = 1;
  const MIGRATIONS = {};
  const LISTS = ['workouts', 'sessions', 'measurements', 'customExercises', 'favorites', 'programs', 'photos'];

  /** Checks saved or imported data and brings it up to SCHEMA. Throws an Error with a readable message. */
  function upgrade(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('This is not Workout Tracker data.');
    let v = d.version == null ? 1 : Number(d.version);
    if (!Number.isInteger(v) || v < 1) throw new Error(`Unknown data version “${d.version}”.`);
    if (v > SCHEMA) throw new Error(`This data was saved by a newer version of the app (data version ${v}; this version reads up to ${SCHEMA}). Update the app to open it.`);
    for (const k of LISTS) if (d[k] != null && !Array.isArray(d[k])) throw new Error(`The data is damaged: “${k}” should be a list.`);
    for (const k of ['settings', 'active']) if (d[k] != null && (typeof d[k] !== 'object' || Array.isArray(d[k]))) throw new Error(`The data is damaged: “${k}” has the wrong shape.`);
    for (; v < SCHEMA; v++) d = MIGRATIONS[v](d);
    d.version = SCHEMA;
    return d;
  }

  // Number settings typed by the user. Blank increment / barWeight = the unit's default.
  const NUM_SETTINGS = {
    increment: { blank: true, min: 0, max: 100, msg: 'Weight step must be a number above 0 (up to 100), or empty for the default' },
    barWeight: { blank: true, min: 0, max: 200, msg: 'Bar weight must be a number above 0 (up to 200), or empty for the default' },
    volMin: { int: true, min: 1, max: 100, msg: 'Weekly sets must be whole numbers from 1 to 100' },
    volMax: { int: true, min: 1, max: 100, msg: 'Weekly sets must be whole numbers from 1 to 100' },
  };
  /** Validates a number setting. `settings` (optional) is used to check volMin < volMax. Returns {value} or {error}. */
  function checkSetting(key, raw, settings) {
    const r = NUM_SETTINGS[key];
    const s = String(raw == null ? '' : raw).trim();
    if (s === '') return r.blank ? { value: '' } : { error: r.msg };
    const n = /^\d+([.,]\d+)?$/.test(s) ? H.num(s) : null;
    if (n == null || n > r.max || (r.int ? !Number.isInteger(n) || n < r.min : n <= r.min)) return { error: r.msg };
    if (settings && key === 'volMin' && n >= +settings.volMax) return { error: 'The minimum weekly sets must be below the maximum' };
    if (settings && key === 'volMax' && n <= +settings.volMin) return { error: 'The maximum weekly sets must be above the minimum' };
    return { value: r.blank ? String(n) : n };
  }
  /** Replaces invalid number settings (e.g. typed before they were checked) with the defaults. */
  function cleanSettings(s) {
    const def = defaults().settings;
    Object.keys(NUM_SETTINGS).forEach(k => { const r = checkSetting(k, s[k]); s[k] = r.error ? def[k] : r.value; });
    if (s.volMin >= s.volMax) { s.volMin = def.volMin; s.volMax = def.volMax; }
    return s;
  }

  const defaults = () => ({
    version: SCHEMA,
    workouts: [],        // templates: {id, name, notes, items:[{uid, exId, group, rest, note, sets:[{type,reps,weight,rir}]}]}
    sessions: [],        // logged: {id, name, workoutId, start, end, items:[{uid, exId, group, rest, note, sets:[{uid,type,weight,reps,rir,done}]}]}
    measurements: [],    // {id, date, weight, height, bodyFat, ...}
    customExercises: [], // {id, name, primary, secondary, equipment, custom:true}
    active: null,        // in-progress session
    settings: { unit: 'kg', length: 'cm', defaultRest: 90, theme: 'auto', sound: true, progression: true, increment: '', barWeight: '', haptics: true, setSound: true, volMin: 10, volMax: 20, fatigueCurve: true, fatigueNovelty: true, fatigueStretch: true, fatigueReadyTime: true },
    favorites: [],       // exercise ids
    programs: [],        // multi-week plans
    photos: [],          // progress photo metadata {id, date, note}
  });

  // In the desktop app (Electron), data lives in a JSON file on disk; in a browser, in localStorage.
  const desktop = window.desktop || null;
  let pending = null, saveTimer = null, writing = Promise.resolve();
  const flush = () => {
    clearTimeout(saveTimer);
    if (pending == null) return writing;
    const text = pending;
    pending = null;
    let started;
    try { started = Promise.resolve(desktop.save(text)); } catch (e) { started = Promise.reject(e); }
    writing = started.then(() => {}, e => {
      console.error('Failed to save', e);
      if (window.UI) UI.toast('Could not save your data to disk');
    });
    return writing;
  };
  if (desktop) {
    window.addEventListener('beforeunload', () => {
      clearTimeout(saveTimer);
      if (pending != null) { desktop.saveSync(pending); pending = null; }
    });
    // Save at once when the app is hidden (phone: home button, app switcher, screen off). The page may be
    // frozen or killed after this point, and `beforeunload` doesn't reliably fire in the Android WebView.
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }

  const Store = {
    data: defaults(),
    desktop,
    /** Goes up whenever the data is saved, loaded, replaced or reset: calc.js keeps results until it changes. */
    rev: 0,
    /** Set when saved data couldn't be read: {message, raw}. While set nothing is saved, so the original is never overwritten. */
    loadError: null,
    /** Write any pending change right away. Resolves once it is written. */
    flushNow() { return desktop ? flush() : Promise.resolve(); },
    /** Replace the data with `d` (validated and upgraded first; throws without changing anything if `d` can't be used). */
    apply(d) {
      d = upgrade(d);
      const data = Object.assign(defaults(), d);
      delete data.photoData; // backup files carry the images; the saved data never does
      data.settings = cleanSettings(Object.assign(defaults().settings, d.settings || {}));
      this.data = data;
      this.rev++;
    },
    /** Throws a readable Error if `d` can't be imported. */
    validate(d) { upgrade(JSON.parse(JSON.stringify(d))); },
    _loadText(text) {
      let d;
      try { d = JSON.parse(text); } catch (e) { return this._loadFailed('The saved data is damaged (it is not valid JSON).', text); }
      try { this.apply(d); } catch (e) { this._loadFailed(e.message, text); }
    },
    _loadFailed(message, raw) {
      console.error('Failed to load data:', message);
      this.loadError = { message, raw: raw == null ? null : raw };
      this.data = defaults();
    },
    async init() {
      if (!desktop) { this.load(); return; }
      let text = null;
      try { text = await desktop.load(); }
      catch (e) { this._loadFailed(`Your data couldn't be read from storage (${(e && e.message) || e}).`, null); }
      if (text) this._loadText(text);
      H.rebuildExIndex();
      // optional adapter methods (phone, js/mobile.js): keep data that loaded fine as the last-good copy, and
      // offer the copies that still read fine when it didn't
      if (!this.loadError && text && desktop.saveBackup) desktop.saveBackup(text).catch(e => console.error('Could not keep a last-good copy', e));
      if (this.loadError && desktop.loadBackups) this.loadError.backups = this._usableBackups(await desktop.loadBackups());
    },
    /** The copies that read fine, can be loaded and differ from the unreadable data: [{kind, text, sessions}]. */
    _usableBackups(list) {
      const raw = this.loadError.raw;
      return (list || []).filter(b => b && b.text && b.text !== raw).map(b => {
        try { const d = JSON.parse(b.text); this.validate(d); return { kind: b.kind, text: b.text, sessions: (d.sessions || []).length }; }
        catch (e) { return null; }
      }).filter(Boolean);
    },
    load() {
      let raw = null;
      try { raw = localStorage.getItem(KEY); }
      catch (e) { this._loadFailed(`This browser blocked access to the saved data (${e.message}).`, null); }
      if (raw) this._loadText(raw);
      H.rebuildExIndex();
    },
    /**
     * Leave the "couldn't read your data" state. The unreadable data is first kept in a separate place
     * (never overwritten later). Throws if that fails, unless `force` is set.
     */
    async clearLoadError({ force = false } = {}) {
      const raw = this.loadError && this.loadError.raw;
      if (raw) {
        try {
          if (desktop) await desktop.keepAside(raw);
          else localStorage.setItem(`${KEY}.unreadable-${Date.now()}`, raw);
        } catch (e) { if (!force) throw e; }
      }
      this.loadError = null;
    },
    /** Keep a safety copy of `data` (default: the current data) before a destructive action. One copy is kept. */
    async snapshot(reason, data = this.data) {
      if (this.loadError) throw new Error('Your saved data could not be read');
      const text = JSON.stringify({ reason, at: Date.now(), data });
      if (desktop) await desktop.saveSnapshot(text);
      else localStorage.setItem(SNAPSHOT_KEY, text);
    },
    /** The safety copy {reason, at, data}, or null. */
    async loadSnapshot() {
      const text = desktop ? await desktop.loadSnapshot() : localStorage.getItem(SNAPSHOT_KEY);
      if (!text) return null;
      try { const s = JSON.parse(text); return s && s.data ? s : null; } catch (e) { return null; }
    },
    /** Swap the current data with the safety copy, so a restore can itself be undone. Returns the restored copy. */
    async restoreSnapshot() {
      const snap = await this.loadSnapshot();
      if (!snap) throw new Error('There is no safety copy');
      this.validate(snap.data);
      await this.snapshot('restore');
      this.replace(snap.data);
      return snap;
    },
    save() {
      this.rev++;
      if (this.loadError) { console.warn('Not saving: the saved data could not be read'); return; }
      if (desktop) {
        pending = JSON.stringify(this.data);
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flush, 300);
        return;
      }
      const text = JSON.stringify(this.data);
      try {
        localStorage.setItem(KEY, text);
      } catch (e) {
        // the safety copy shares the browser's storage space: the data itself comes first
        if (localStorage.getItem(SNAPSHOT_KEY) != null) {
          try {
            localStorage.removeItem(SNAPSHOT_KEY);
            localStorage.setItem(KEY, text);
            if (window.UI) UI.toast('Storage is full: the safety copy was removed to make room for your data');
            return;
          } catch (e2) { /* still full */ }
        }
        console.error('Failed to save', e);
        if (window.UI) UI.toast('Could not save — storage full or blocked');
      }
    },
    replace(d) {
      this.apply(d);
      H.rebuildExIndex();
      this.save();
    },
    reset() {
      this.data = defaults();
      this.rev++;
      H.rebuildExIndex();
      this.save();
    },
  };

  window.Store = Store;
  H.checkSetting = checkSetting; // number-setting validation lives with the data rules above
})();
