/* Data store, persistence and calculation helpers. Everything lives in localStorage. */
(function () {
  const KEY = 'workout-tracker-v1';

  const defaults = () => ({
    version: 1,
    workouts: [],        // templates: {id, name, notes, items:[{uid, exId, group, rest, note, sets:[{type,reps,weight,rir}]}]}
    sessions: [],        // logged: {id, name, workoutId, start, end, items:[{uid, exId, group, rest, note, sets:[{uid,type,weight,reps,rir,done}]}]}
    measurements: [],    // {id, date, weight, height, bodyFat, ...}
    customExercises: [], // {id, name, primary, secondary, equipment, custom:true}
    active: null,        // in-progress session
    settings: { unit: 'kg', length: 'cm', defaultRest: 90, theme: 'auto', sound: true },
  });

  // In the desktop app (Electron), data lives in a JSON file on disk; in a browser, in localStorage.
  const desktop = window.desktop || null;
  let pending = null, saveTimer = null;
  const flush = () => {
    clearTimeout(saveTimer);
    if (pending == null) return;
    const text = pending;
    pending = null;
    desktop.save(text).catch(e => {
      console.error('Failed to save', e);
      UI.toast('Could not save your data to disk');
    });
  };
  if (desktop) {
    window.addEventListener('beforeunload', () => {
      clearTimeout(saveTimer);
      if (pending != null) { desktop.saveSync(pending); pending = null; }
    });
  }

  const Store = {
    data: defaults(),
    desktop,
    /** write any pending change right away (used when the phone app goes to the background) */
    flushNow() { if (desktop) flush(); },
    apply(d) {
      this.data = Object.assign(defaults(), d);
      this.data.settings = Object.assign(defaults().settings, d.settings || {});
    },
    async init() {
      if (!desktop) { this.load(); return; }
      try {
        const text = await desktop.load();
        if (text) this.apply(JSON.parse(text));
      } catch (e) {
        console.error('Failed to load data', e);
      }
      rebuildExIndex();
    },
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) this.apply(JSON.parse(raw));
      } catch (e) {
        console.error('Failed to load data', e);
      }
      rebuildExIndex();
    },
    save() {
      if (desktop) {
        pending = JSON.stringify(this.data);
        clearTimeout(saveTimer);
        saveTimer = setTimeout(flush, 300);
        return;
      }
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (e) {
        console.error('Failed to save', e);
        UI && UI.toast && UI.toast('Could not save — storage full or blocked');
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

  /* ---------- session calculations ---------- */
  const isWorking = s => s.type !== 'W';
  const doneSets = item => item.sets.filter(s => s.done);
  const setVolume = s => (num(s.weight) || 0) * (num(s.reps) || 0);
  const e1rm = (w, r) => { w = num(w); r = num(r); if (!w || !r) return 0; if (r === 1) return w; return w * (1 + Math.min(r, 15) / 30); };

  function sessionStats(sess) {
    let volume = 0, sets = 0, reps = 0;
    sess.items.forEach(it => doneSets(it).forEach(s => {
      volume += setVolume(s);
      if (isWorking(s)) sets++;
      reps += num(s.reps) || 0;
    }));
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
      const m = map[it.exId] || (map[it.exId] = { exId: it.exId, sets: 0, reps: 0, volume: 0, sessions: 0, best1rm: 0, bestWeight: 0, bestSet: null, last: 0 });
      m.sessions++;
      m.last = Math.max(m.last, sess.start);
      ds.forEach(s => {
        m.sets++;
        m.reps += num(s.reps) || 0;
        m.volume += setVolume(s);
        const est = e1rm(s.weight, s.reps);
        if (est > m.best1rm) { m.best1rm = est; m.bestSet = s; }
        m.bestWeight = Math.max(m.bestWeight, num(s.weight) || 0);
      });
    }));
    return Object.values(map);
  }

  /** Best e1RM for an exercise across sessions that started before `before`. */
  function bestE1rmBefore(exId, before) {
    let best = 0;
    Store.data.sessions.forEach(sess => {
      if (sess.start >= before) return;
      sess.items.forEach(it => {
        if (it.exId !== exId) return;
        doneSets(it).filter(isWorking).forEach(s => (best = Math.max(best, e1rm(s.weight, s.reps))));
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

  window.Store = Store;
  window.H = {
    uid, clone, pad, dayKey, parseDay, startOfDay, startOfWeek, startOfMonth, addDays, addMonths, num,
    fmtDur, fmtDurLong, fmtNum, fmtVol, fmtDate, fmtTime, esc,
    ex, allExercises, rebuildExIndex,
    isWorking, doneSets, setVolume, e1rm, sessionStats, sessionsBetween, sortedSessions,
    muscleSets, groupSets, exerciseStats, prsBetween, bestE1rmBefore, lastSetsFor, sessionsByDay, weekStreak,
    MEASURE_FIELDS, unitFor, sortedMeasurements, latestMeasure, bmi,
  };
})();
