/* Data store, persistence and calculation helpers.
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
    const n = /^\d+([.,]\d+)?$/.test(s) ? num(s) : null;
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
      rebuildExIndex();
    },
    load() {
      let raw = null;
      try { raw = localStorage.getItem(KEY); }
      catch (e) { this._loadFailed(`This browser blocked access to the saved data (${e.message}).`, null); }
      if (raw) this._loadText(raw);
      rebuildExIndex();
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
      rebuildExIndex();
      this.save();
    },
    reset() {
      this.data = defaults();
      rebuildExIndex();
      this.save();
    },
  };

  /* ---------- exercises ---------- */
  let exIndex = {};
  function rebuildExIndex() {
    exIndex = {};
    ExerciseDB.builtin.forEach(e => (exIndex[e.id] = e));
    (Store.data.customExercises || []).forEach(e => (exIndex[e.id] = e));
  }
  const allExercises = () => ExerciseDB.builtin.concat(Store.data.customExercises || []).sort((a, b) => a.name.localeCompare(b.name));
  const ex = id => exIndex[id] || { id, name: 'Unknown exercise', primary: [], secondary: [], equipment: 'Other' };

  /* ---------- misc helpers ---------- */
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clone = o => JSON.parse(JSON.stringify(o));
  const pad = n => String(n).padStart(2, '0');
  const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const startOfDay = d => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };
  const startOfWeek = d => { d = startOfDay(d); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return d; }; // Monday
  const startOfMonth = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), 1); };
  const addDays = (d, n) => { d = new Date(d); d.setDate(d.getDate() + n); return d; };
  const addMonths = (d, n) => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth() + n, 1); };
  const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };

  const fmtDur = sec => {
    sec = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  };
  const fmtDurLong = sec => {
    sec = Math.round(sec || 0);
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return h ? `${h}h ${m}m` : `${m}m`;
  };
  const fmtNum = (n, dec = 0) => (n == null || isNaN(n) ? '–' : Number(n).toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: 0 }));
  const fmtVol = n => {
    const u = Store.data.settings.unit;
    if (n >= 1e6) return `${fmtNum(n / 1e6, 2)}M ${u}`;
    if (n >= 1e4) return `${fmtNum(n / 1e3, 1)}k ${u}`;
    return `${fmtNum(n)} ${u}`;
  };
  const fmtDate = (d, opts = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(d).toLocaleDateString(undefined, opts);
  const fmtTime = d => new Date(d).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- exercise types ----------
   * wr     weight × reps (default)
   * bw     bodyweight × reps, optional added weight (weight field = added load)
   * assist assisted bodyweight (weight field = assistance, subtracted from body weight)
   * dur    time held (time field, seconds; optional added weight)
   * dist   distance + time (cardio)
   */
  const TYPE_LABEL = { wr: 'Weight × reps', bw: 'Bodyweight', assist: 'Assisted bodyweight', dur: 'Timed hold', dist: 'Distance & time' };
  const DUR_BASES = new Set(['Plank', 'Side Plank', 'Hollow Body Hold', 'Wall Sit', 'Dead Hang', 'L-Sit', 'Copenhagen Plank', 'Battle Ropes', 'Bear Crawl', 'Sled Push', 'Jump Rope']);
  const DIST_BASES = new Set(['Running', 'Treadmill Run', 'Cycling', 'Stationary Bike', 'Rowing Machine', 'Elliptical', 'Stair Climber', 'Walking', 'Incline Walk', 'Swimming']);
  function exType(e) {
    if (!e) return 'wr';
    if (e.type) return e.type;
    const base = e.base || e.name;
    if (DIST_BASES.has(base)) return 'dist';
    if (DUR_BASES.has(base)) return 'dur';
    if (/^Assisted /.test(base)) return 'assist';
    if (e.equipment === 'Bodyweight' || e.equipment === 'Suspension' || /^Weighted (Pull|Chin)-up/.test(base)) return 'bw';
    return 'wr';
  }
  /** Which fields a set row shows: a = first input, b = second input. */
  function typeFields(t) {
    const u = Store.data.settings.unit, d = Store.data.settings.length === 'in' ? 'mi' : 'km';
    return {
      wr: { a: 'weight', aLabel: u, b: 'reps', bLabel: 'Reps', rir: true },
      bw: { a: 'weight', aLabel: '+' + u, b: 'reps', bLabel: 'Reps', rir: true },
      assist: { a: 'weight', aLabel: '−' + u, b: 'reps', bLabel: 'Reps', rir: true },
      dur: { a: 'weight', aLabel: '+' + u, b: 'time', bLabel: 'Time', rir: false },
      dist: { a: 'dist', aLabel: d, b: 'time', bLabel: 'Time', rir: false },
    }[t] || typeFields('wr');
  }
  /** "1:30", "90", "1:02:00" → seconds */
  function parseTime(v) {
    if (v == null || v === '') return null;
    const parts = String(v).trim().split(':').map(x => parseFloat(x.replace(',', '.')));
    if (parts.some(isNaN)) return null;
    return parts.reduce((a, x) => a * 60 + x, 0);
  }
  const fmtClock = sec => (sec == null ? '' : fmtDur(sec));
  /** Current body weight (latest measurement), used for bodyweight volume. */
  function bodyWeight() {
    const m = latestMeasure('weight');
    return m ? m.weight : 0;
  }
  /** Effective load of a set (what the muscles moved). */
  function loadOf(s, t) {
    const w = num(s.weight) || 0;
    if (t === 'bw') return bodyWeight() + w;
    if (t === 'assist') return Math.max(0, bodyWeight() - w);
    return w;
  }
  const isWorking = s => s.type !== 'W';
  const doneSets = item => item.sets.filter(s => s.done);
  /** Volume of one set; `e` is the exercise (needed for bodyweight types). */
  function setVolume(s, e) {
    const t = exType(e);
    if (t === 'dur' || t === 'dist') return 0;
    return loadOf(s, t) * (num(s.reps) || 0);
  }
  const e1rm = (w, r) => { w = num(w); r = num(r); if (!w || !r) return 0; if (r === 1) return w; return w * (1 + Math.min(r, 15) / 30); };
  const setE1rm = (s, t) => (t === 'dur' || t === 'dist' ? 0 : e1rm(loadOf(s, t), s.reps));
  /** Human-readable set, e.g. "80 kg × 8", "BW+10 × 6", "0:45", "5 km · 25:00" */
  function fmtSet(s, e, short) {
    const t = exType(e), u = short ? '' : ' ' + Store.data.settings.unit;
    const w = num(s.weight);
    if (t === 'dist') return [num(s.dist) ? `${fmtNum(num(s.dist), 2)} ${Store.data.settings.length === 'in' ? 'mi' : 'km'}` : '', s.time ? fmtClock(parseTime(s.time)) : ''].filter(Boolean).join(' · ') || '–';
    if (t === 'dur') return `${s.time ? fmtClock(parseTime(s.time)) : '–'}${w ? ` +${fmtNum(w, 2)}${u}` : ''}`;
    if (t === 'bw') return `${w ? `BW+${fmtNum(w, 2)}` : 'BW'} × ${s.reps || '?'}`;
    if (t === 'assist') return `${w ? `BW−${fmtNum(w, 2)}` : 'BW'} × ${s.reps || '?'}`;
    return `${w ? fmtNum(w, 2) + u + ' × ' : ''}${s.reps || '?'}`;
  }
  /** A set counts as filled in when its main value is present. */
  function setFilled(s, t) {
    if (t === 'dist') return !!(num(s.dist) || parseTime(s.time));
    if (t === 'dur') return !!parseTime(s.time);
    return !!num(s.reps);
  }

  /* ---------- session calculations ---------- */
  function sessionStats(sess) {
    let volume = 0, sets = 0, reps = 0;
    sess.items.forEach(it => {
      const e = ex(it.exId);
      doneSets(it).forEach(s => {
        volume += setVolume(s, e);
        if (isWorking(s)) sets++;
        reps += num(s.reps) || 0;
      });
    });
    const duration = sess.end ? (sess.end - sess.start) / 1000 : (Date.now() - sess.start) / 1000;
    return { volume, sets, reps, duration, exercises: sess.items.filter(it => doneSets(it).length).length };
  }

  const sessionsBetween = (from, to) => Store.data.sessions.filter(s => s.start >= +from && s.start < +to);
  const sortedSessions = () => Store.data.sessions.slice().sort((a, b) => b.start - a.start);

  /** Sets per muscle. Primary muscle = 1 set, secondary = 0.5 set. Warm-ups excluded. */
  function muscleSets(sessions) {
    const out = {};
    Object.keys(ExerciseDB.MUSCLES).forEach(m => (out[m] = 0));
    sessions.forEach(sess => sess.items.forEach(it => {
      const e = ex(it.exId);
      const n = doneSets(it).filter(isWorking).length;
      if (!n) return;
      e.primary.forEach(m => (out[m] = (out[m] || 0) + n));
      e.secondary.forEach(m => (out[m] = (out[m] || 0) + n * 0.5));
    }));
    return out;
  }

  /** Sets per body group — each set counted once per group it hits (primary muscles only). */
  function groupSets(sessions) {
    const out = {};
    Object.keys(ExerciseDB.GROUPS).forEach(g => (out[g] = 0));
    sessions.forEach(sess => sess.items.forEach(it => {
      const e = ex(it.exId);
      const n = doneSets(it).filter(isWorking).length;
      if (!n) return;
      const groups = new Set(e.primary.map(m => ExerciseDB.MUSCLE_GROUP[m]));
      groups.forEach(g => (out[g] = (out[g] || 0) + n));
    }));
    return out;
  }

  /** Per-exercise aggregates across sessions. */
  function exerciseStats(sessions) {
    const map = {};
    sessions.forEach(sess => sess.items.forEach(it => {
      const ds = doneSets(it).filter(isWorking);
      if (!ds.length) return;
      const e = ex(it.exId), t = exType(e);
      const m = map[it.exId] || (map[it.exId] = { exId: it.exId, sets: 0, reps: 0, volume: 0, sessions: 0, best1rm: 0, bestWeight: 0, bestSet: null, bestTime: 0, bestDist: 0, last: 0 });
      m.sessions++;
      m.last = Math.max(m.last, sess.start);
      ds.forEach(s => {
        m.sets++;
        m.reps += num(s.reps) || 0;
        m.volume += setVolume(s, e);
        const est = setE1rm(s, t);
        if (est > m.best1rm) { m.best1rm = est; m.bestSet = s; }
        m.bestWeight = Math.max(m.bestWeight, num(s.weight) || 0);
        const tm = parseTime(s.time) || 0, d = num(s.dist) || 0;
        if (t === 'dur' && tm > m.bestTime) { m.bestTime = tm; m.bestSet = s; }
        if (t === 'dist' && d > m.bestDist) { m.bestDist = d; m.bestSet = s; }
        if (!m.bestSet) m.bestSet = s;
      });
    }));
    return Object.values(map);
  }

  /** Best e1RM for an exercise across sessions that started before `before`. */
  function bestE1rmBefore(exId, before) {
    let best = 0;
    const t = exType(ex(exId));
    Store.data.sessions.forEach(sess => {
      if (sess.start >= before) return;
      sess.items.forEach(it => {
        if (it.exId !== exId) return;
        doneSets(it).filter(isWorking).forEach(s => (best = Math.max(best, setE1rm(s, t))));
      });
    });
    return best;
  }

  /** Personal records (best e1RM per exercise) set within [from, to). */
  function prsBetween(from, to) {
    const out = [];
    const inRange = sessionsBetween(from, to);
    const stats = exerciseStats(inRange);
    stats.forEach(st => {
      if (!st.best1rm) return;
      const prev = bestE1rmBefore(st.exId, +from);
      if (st.best1rm > prev) out.push({ ...st, prev });
    });
    return out.sort((a, b) => b.best1rm - a.best1rm);
  }

  /** Last logged sets for an exercise (for "previous" column). */
  function lastSetsFor(exId, excludeId) {
    const ss = sortedSessions();
    for (const sess of ss) {
      if (sess.id === excludeId) continue;
      const it = sess.items.find(i => i.exId === exId && doneSets(i).length);
      if (it) return doneSets(it);
    }
    return null;
  }

  /* ---------- records & personal bests ---------- */
  /** All-time records for an exercise, from finished sessions (optionally excluding one) plus `extraSets`. */
  function exerciseRecords(exId, { excludeId = null, extraSets = [] } = {}) {
    const e = ex(exId), t = exType(e);
    const r = { type: t, count: 0, e1rm: null, load: null, reps: null, time: null, dist: null, volume: null, repMax: {} };
    const consider = (s, date, sessId) => {
      if (!isWorking(s)) return;
      r.count++;
      const est = setE1rm(s, t), load = loadOf(s, t), reps = num(s.reps) || 0;
      const tm = parseTime(s.time) || 0, d = num(s.dist) || 0;
      if (est && (!r.e1rm || est > r.e1rm.value)) r.e1rm = { value: est, set: s, date, sessId };
      if (load && t !== 'dur' && t !== 'dist' && (!r.load || load > r.load.value)) r.load = { value: load, set: s, date, sessId };
      if (reps && (!r.reps || reps > r.reps.value)) r.reps = { value: reps, set: s, date, sessId };
      if (tm && (!r.time || tm > r.time.value)) r.time = { value: tm, set: s, date, sessId };
      if (d && (!r.dist || d > r.dist.value)) r.dist = { value: d, set: s, date, sessId };
      if (reps && load && reps <= 15) {
        // best load lifted for at least N reps, N = 1..reps
        for (let n = 1; n <= reps; n++) if (!r.repMax[n] || load > r.repMax[n].value) r.repMax[n] = { value: load, set: s, date, sessId };
      }
    };
    Store.data.sessions.forEach(sess => {
      if (sess.id === excludeId) return;
      sess.items.forEach(it => {
        if (it.exId !== exId) return;
        let vol = 0;
        doneSets(it).forEach(s => { consider(s, sess.start, sess.id); vol += setVolume(s, e); });
        if (vol && (!r.volume || vol > r.volume.value)) r.volume = { value: vol, date: sess.start, sessId: sess.id };
      });
    });
    extraSets.forEach(s => consider(s, Date.now(), null));
    return r;
  }

  /** Which records a set breaks, compared with `recs` (from exerciseRecords). Empty when there is no history. */
  function prKinds(s, exId, recs) {
    if (!isWorking(s) || !recs.count) return [];
    const t = recs.type, out = [];
    const est = setE1rm(s, t), load = loadOf(s, t), reps = num(s.reps) || 0;
    const tm = parseTime(s.time) || 0, d = num(s.dist) || 0;
    if (t === 'dur') { if (tm && (!recs.time || tm > recs.time.value)) out.push('Longest hold'); return out; }
    if (t === 'dist') {
      if (d && (!recs.dist || d > recs.dist.value)) out.push('Distance');
      if (tm && (!recs.time || tm > recs.time.value)) out.push('Duration');
      return out;
    }
    if (est && (!recs.e1rm || est > recs.e1rm.value + 0.01)) out.push('Est. 1RM');
    if (load && (!recs.load || load > recs.load.value + 0.01)) out.push(t === 'wr' ? 'Heaviest' : 'Heaviest load');
    if (reps && load && reps <= 15 && recs.repMax[reps] && load > recs.repMax[reps].value + 0.01 && !out.length) out.push(`${reps}-rep best`);
    if (!load && reps && (!recs.reps || reps > recs.reps.value)) out.push('Most reps');
    return out;
  }

  /* ---------- progression suggestions ---------- */
  const parseRange = v => {
    const m = String(v || '').match(/(\d+)\s*[-–]\s*(\d+)/);
    if (m) return [+m[1], +m[2]];
    const n = parseInt(v, 10);
    return isNaN(n) ? null : [n, n];
  };
  /** Next target for an exercise, based on its last session and RIR. Returns {weight, reps, time, note} or null. */
  function suggestNext(exId, targetReps) {
    if (Store.data.settings.progression === false) return null;
    const last = lastSetsFor(exId);
    if (!last) return null;
    const work = last.filter(isWorking);
    if (!work.length) return null;
    const t = exType(ex(exId));
    const inc = num(Store.data.settings.increment) || (Store.data.settings.unit === 'lb' ? 5 : 2.5);
    if (t === 'dur') {
      const best = Math.max(...work.map(s => parseTime(s.time) || 0));
      return best ? { time: fmtClock(best + 5), note: '+5 s' } : null;
    }
    if (t === 'dist') return null;
    const top = Math.max(...work.map(s => num(s.weight) || 0));
    const atTop = work.filter(s => (num(s.weight) || 0) === top);
    const lastReps = Math.max(...atTop.map(s => num(s.reps) || 0));
    const range = parseRange(targetReps) || [lastReps, lastReps];
    const rirs = atTop.map(s => num(s.rir)).filter(x => x != null);
    const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
    const hitTop = atTop.every(s => (num(s.reps) || 0) >= range[1]);
    const round = v => Math.round(v / inc) * inc;
    if (t === 'assist') {
      if (hitTop && (avgRir == null || avgRir >= 1)) return { weight: top ? String(Math.max(0, round(top - inc))) : '', reps: String(range[0]), note: `−${fmtNum(inc, 2)} assist` };
      return { weight: top ? String(top) : '', reps: String(Math.min(range[1], lastReps + 1)), note: '+1 rep' };
    }
    if (hitTop && (avgRir == null || avgRir >= 1) && (top || t === 'wr')) {
      return { weight: String(round(top + inc)), reps: String(range[0]), note: `+${fmtNum(inc, 2)} ${Store.data.settings.unit}` };
    }
    if (avgRir != null && avgRir < 1 && !hitTop) return { weight: top ? String(top) : '', reps: String(Math.max(range[0], lastReps)), note: 'repeat' };
    return { weight: top ? String(top) : '', reps: String(Math.min(range[1], lastReps + 1)), note: '+1 rep' };
  }

  /* ---------- recovery & weekly volume ---------- */
  // Fatigue model. Each recent working set adds load to its muscles (12.5 % primary, 6.25 % secondary,
  // so ~8 fresh sets = 100 %), which then fades. Options (Settings → Recovery), all on by default:
  //  fatigueCurve:   fade fast-then-slow (half-life ~18 h: ~40 % left at 24 h, ~16 % at 48 h) instead of a
  //                  straight 72 h line — strength mostly returns within 24–48 h (Refalo 2023, Morán-Navarro 2017).
  //  fatigueNovelty: an exercise not done in the previous 4 weeks counts ×1.5 and recovers 25 % slower
  //                  (repeated bout effect: the first exposure does the most damage).
  //  fatigueStretch: exercises loading muscles at long lengths recover 25 % slower (more soreness and
  //                  slower strength recovery after lengthened-position work).
  const RECOVERY_HOURS = 72, HALF_LIFE_H = 18, READY_BELOW = 30, NOVEL_DAYS = 28;
  const STRETCH = new Set([
    'Chest Fly', 'Incline Chest Fly', 'Decline Chest Fly', 'Cable Crossover', 'Low-to-High Cable Fly', 'High-to-Low Cable Fly',
    'Suspension Fly', 'Pullover', 'Chest Dip', 'Triceps Dip', 'Deficit Deadlift', 'Romanian Deadlift', 'Stiff-Leg Deadlift',
    'Single-Leg Romanian Deadlift', 'Good Morning', 'Lean-Away Lateral Raise', 'Incline Curl', 'Bayesian Curl',
    'Overhead Triceps Extension', 'Skull Crusher', 'Squat', 'Front Squat', 'Pause Squat', 'Hack Squat', 'Pendulum Squat',
    'Bulgarian Split Squat', 'Split Squat', 'Lunge', 'Reverse Lunge', 'Walking Lunge', 'Lateral Lunge', 'Sissy Squat',
    'Pistol Squat', 'Seated Leg Curl', 'Nordic Hamstring Curl', 'Glute-Ham Raise', 'Donkey Calf Raise',
  ]);
  const isStretchEx = e => STRETCH.has(e.base || e.name);
  const fatigueOpts = () => {
    const s = Store.data.settings;
    return { curve: s.fatigueCurve !== false, novelty: s.fatigueNovelty !== false, stretch: s.fatigueStretch !== false };
  };
  /** Share of a set's load still left after `hours`; `slow` stretches the recovery time (1 = normal). */
  function fatigueLeft(hours, slow, curve) {
    if (hours < 0) return 0;
    if (curve) { const h = HALF_LIFE_H * slow; return hours >= h * 8 ? 0 : Math.pow(0.5, hours / h); }
    return Math.max(0, 1 - hours / (RECOVERY_HOURS * slow));
  }
  /** Every recent load on every muscle: [{m, load, end, slow}], ready to evaluate at any time. */
  function fatigueContribs(now, o) {
    const horizon = (o.curve ? HALF_LIFE_H * 8 : RECOVERY_HOURS) * 1.6 * 36e5; // covers the slowest case
    const recent = Store.data.sessions.filter(s => now - (s.end || s.start) < horizon);
    let lastDone = null;
    if (o.novelty) { // exId -> session starts where it was trained, to spot exercises new to the lifter
      lastDone = {};
      Store.data.sessions.forEach(s => s.items.forEach(it => {
        if (doneSets(it).some(isWorking)) (lastDone[it.exId] = lastDone[it.exId] || []).push(s.start);
      }));
    }
    const out = [];
    recent.forEach(sess => {
      const end = sess.end || sess.start;
      sess.items.forEach(it => {
        const e = ex(it.exId);
        const n = doneSets(it).filter(isWorking).length;
        if (!n) return;
        let mult = 1, slow = 1;
        if (o.novelty && !lastDone[it.exId].some(t => t < sess.start && t >= sess.start - NOVEL_DAYS * 864e5)) { mult *= 1.5; slow *= 1.25; }
        if (o.stretch && isStretchEx(e)) slow *= 1.25;
        e.primary.forEach(m => out.push({ m, load: n * 12.5 * mult, end, slow }));
        e.secondary.forEach(m => out.push({ m, load: n * 6.25 * mult, end, slow }));
      });
    });
    return out;
  }
  function fatigueAt(contribs, t, curve) {
    const out = {};
    Object.keys(ExerciseDB.MUSCLES).forEach(m => (out[m] = 0));
    contribs.forEach(c => (out[c.m] += c.load * fatigueLeft((t - c.end) / 36e5, c.slow, curve)));
    Object.keys(out).forEach(m => (out[m] = Math.min(100, Math.round(out[m]))));
    return out;
  }
  /** Fatigue % per muscle (0 = fully recovered). */
  function muscleFatigue(now = Date.now()) {
    const o = fatigueOpts();
    return fatigueAt(fatigueContribs(now, o), now, o.curve);
  }
  /** Fatigue % per muscle plus `readyIn`: hours until each muscle drops below the "ready to train" line (0 = ready). */
  function muscleRecovery(now = Date.now()) {
    const o = fatigueOpts();
    const contribs = fatigueContribs(now, o);
    const fatigue = fatigueAt(contribs, now, o.curve);
    const readyIn = {};
    Object.keys(fatigue).forEach(m => (readyIn[m] = 0));
    let pending = Object.keys(fatigue).filter(m => fatigue[m] >= READY_BELOW);
    for (let h = 1; pending.length && h <= 24 * 7; h++) { // fatigue only falls, so step forward an hour at a time
      const f = fatigueAt(contribs, now + h * 36e5, o.curve);
      pending = pending.filter(m => (f[m] >= READY_BELOW ? true : ((readyIn[m] = h), false)));
    }
    return { fatigue, readyIn, readyBelow: READY_BELOW };
  }
  /** Working sets per muscle this week (Mon → now). */
  const weekMuscleSets = (d = new Date()) => { const ws = startOfWeek(d); return muscleSets(sessionsBetween(ws, addDays(ws, 7))); };

  /* ---------- programs ---------- */
  /** Progress of a program: sessions done, current week, next routine, deload flag, finished flag. */
  function programProgress(p) {
    const done = Store.data.sessions.filter(s => s.programId === p.id).sort((a, b) => a.start - b.start);
    const total = p.weeks * p.daysPerWeek;
    const n = done.length;
    const week = Math.min(p.weeks, Math.floor(n / p.daysPerWeek) + 1);
    const routineId = p.routineIds.length ? p.routineIds[n % p.routineIds.length] : null;
    return {
      done: n, total, week, finished: n >= total,
      dayInWeek: (n % p.daysPerWeek) + 1,
      deload: !!p.deload && week === p.weeks && p.weeks > 1,
      routine: Store.data.workouts.find(w => w.id === routineId) || null,
      last: done[n - 1] || null,
    };
  }
  const activeProgram = () => (Store.data.programs || []).find(p => p.active) || null;

  /** Workout days map dayKey -> [sessions] */
  function sessionsByDay() {
    const m = {};
    Store.data.sessions.forEach(s => (m[dayKey(s.start)] = m[dayKey(s.start)] || []).push(s));
    return m;
  }

  /** Current streak in weeks with ≥1 workout (current week counts if it has one, otherwise starts from last week). */
  function weekStreak() {
    const days = sessionsByDay();
    const weeks = new Set(Object.keys(days).map(k => +startOfWeek(parseDay(k))));
    let w = startOfWeek(new Date());
    if (!weeks.has(+w)) w = addDays(w, -7);
    let n = 0;
    while (weeks.has(+w)) { n++; w = addDays(w, -7); }
    return n;
  }

  /* ---------- measurements ---------- */
  const MEASURE_FIELDS = [
    { key: 'weight', label: 'Body weight', unit: 'w' },
    { key: 'height', label: 'Height', unit: 'l' },
    { key: 'bodyFat', label: 'Body fat', unit: '%' },
    { key: 'neck', label: 'Neck', unit: 'l' },
    { key: 'shoulders', label: 'Shoulders', unit: 'l' },
    { key: 'chest', label: 'Chest', unit: 'l' },
    { key: 'waist', label: 'Waist', unit: 'l' },
    { key: 'hips', label: 'Hips', unit: 'l' },
    { key: 'bicepL', label: 'Bicep (left)', unit: 'l' },
    { key: 'bicepR', label: 'Bicep (right)', unit: 'l' },
    { key: 'forearmL', label: 'Forearm (left)', unit: 'l' },
    { key: 'forearmR', label: 'Forearm (right)', unit: 'l' },
    { key: 'thighL', label: 'Thigh (left)', unit: 'l' },
    { key: 'thighR', label: 'Thigh (right)', unit: 'l' },
    { key: 'calfL', label: 'Calf (left)', unit: 'l' },
    { key: 'calfR', label: 'Calf (right)', unit: 'l' },
  ];
  const unitFor = f => (f.unit === 'w' ? Store.data.settings.unit : f.unit === 'l' ? Store.data.settings.length : '%');
  const sortedMeasurements = () => Store.data.measurements.slice().sort((a, b) => a.date.localeCompare(b.date));
  function latestMeasure(key, beforeOrOn) {
    const ms = sortedMeasurements().filter(m => m[key] != null && (!beforeOrOn || m.date <= beforeOrOn));
    return ms.length ? ms[ms.length - 1] : null;
  }
  function bmi() {
    const w = latestMeasure('weight'), h = latestMeasure('height');
    if (!w || !h) return null;
    let kg = w.weight, cm = h.height;
    if (Store.data.settings.unit === 'lb') kg = kg * 0.453592;
    if (Store.data.settings.length === 'in') cm = cm * 2.54;
    return kg / Math.pow(cm / 100, 2);
  }

  /* ---------- weight unit ---------- */
  const LB_PER_KG = 2.20462;
  /** One weight in `to` units (kg / lb), rounded to 0.01 so kg → lb → kg gives back the same number.
   *  Keeps the type (string sets, number measurements); blank or unreadable values are left as they are. */
  function convertWeight(v, from, to) {
    const n = num(v);
    if (from === to || n == null || (typeof v === 'string' && v.trim() === '')) return v;
    const r = Math.round((to === 'lb' ? n * LB_PER_KG : n / LB_PER_KG) * 100) / 100;
    return typeof v === 'number' ? r : String(r);
  }
  /** Converts every stored weight in `d` (routines, sessions, the active session, body weight, weight step and
   *  bar weight) from one unit to the other and sets settings.unit. Changes `d` in place. */
  function convertWeights(d, from, to) {
    const cw = v => convertWeight(v, from, to);
    const sets = list => (list || []).forEach(w => (w && w.items || []).forEach(it => (it.sets || []).forEach(s => { if ('weight' in s) s.weight = cw(s.weight); })));
    sets(d.workouts); sets(d.sessions); if (d.active) sets([d.active]);
    (d.measurements || []).forEach(m => { if (m.weight != null) m.weight = cw(m.weight); });
    ['increment', 'barWeight'].forEach(k => { if (d.settings[k] !== '') d.settings[k] = cw(d.settings[k]); });
    d.settings.unit = to;
    return d;
  }

  window.Store = Store;
  window.H = {
    convertWeight, convertWeights,
    uid, clone, pad, dayKey, parseDay, startOfDay, startOfWeek, startOfMonth, addDays, addMonths, num,
    fmtDur, fmtDurLong, fmtNum, fmtVol, fmtDate, fmtTime, esc,
    ex, allExercises, rebuildExIndex,
    isWorking, doneSets, setVolume, e1rm, setE1rm, sessionStats, sessionsBetween, sortedSessions,
    TYPE_LABEL, exType, typeFields, parseTime, fmtClock, bodyWeight, loadOf, fmtSet, setFilled,
    exerciseRecords, prKinds, parseRange, suggestNext,
    muscleFatigue, muscleRecovery, isStretchEx, weekMuscleSets, programProgress, activeProgram,
    muscleSets, groupSets, exerciseStats, prsBetween, bestE1rmBefore, lastSetsFor, sessionsByDay, weekStreak,
    MEASURE_FIELDS, unitFor, sortedMeasurements, latestMeasure, bmi, checkSetting,
  };
})();
