/* CSV export and import (Strong, Hevy, or this app's own CSV). */
(function () {
  const { esc } = H;

  /* ---------- CSV basics ---------- */
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', q = false;
    text = text.replace(/^﻿/, '');
    const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    const head = (rows.shift() || []).map(h => h.trim());
    return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
  }
  const cell = v => { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };

  /* ---------- export ---------- */
  const SET_TYPE_NAME = { N: 'normal', W: 'warmup', D: 'dropset', F: 'failure' };
  function exportCSV() {
    const head = ['title', 'start_time', 'end_time', 'description', 'exercise_title', 'superset_id', 'exercise_notes', 'set_index', 'set_type', 'weight', 'weight_unit', 'reps', 'distance', 'distance_unit', 'duration_seconds'];
    const lines = [head.join(',')];
    H.sortedSessions().slice().reverse().forEach(s => s.items.forEach(it => {
      const e = H.ex(it.exId);
      it.sets.forEach((x, j) => lines.push([
        s.name, new Date(s.start).toISOString(), new Date(s.end || s.start).toISOString(), s.notes || '', e.name, it.group || '', it.note || '',
        j, SET_TYPE_NAME[x.type] || 'normal', x.weight || '', Store.data.settings.unit, x.reps || '', x.dist || '', Store.data.settings.length === 'in' ? 'mi' : 'km', H.parseTime(x.time) || '',
      ].map(cell).join(',')));
    }));
    return lines.join('\n') + '\n';
  }

  /* ---------- import ---------- */
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const tokens = s => new Set(norm(s).split(' ').filter(Boolean));
  function similarity(a, b) {
    const A = tokens(a), B = tokens(b);
    let n = 0; A.forEach(t => { if (B.has(t)) n++; });
    return n / Math.max(1, A.size + B.size - n);
  }
  function bestMatches(name, k = 5) {
    return H.allExercises().map(e => [e, similarity(name, e.name)]).sort((a, b) => b[1] - a[1]).slice(0, k);
  }
  function exactMatch(name) {
    const n = norm(name);
    return H.allExercises().find(e => norm(e.name) === n) || null;
  }

  /** "1h 5m" / "45m" / "3600" -> seconds */
  function parseDuration(v) {
    if (!v) return 0;
    if (/^\d+$/.test(v)) return +v;
    let s = 0;
    const h = v.match(/(\d+)\s*h/), m = v.match(/(\d+)\s*m/), sec = v.match(/(\d+)\s*s/);
    if (h) s += +h[1] * 3600; if (m) s += +m[1] * 60; if (sec) s += +sec[1];
    return s;
  }
  function parseDate(v) {
    if (!v) return NaN;
    let t = Date.parse(v);
    if (!isNaN(t)) return t;
    // Hevy: "3 Dec 2026, 18:30"
    t = Date.parse(v.replace(',', ''));
    return t;
  }

  /** Turn rows into normalized sets: {workout, start, end, notes, exercise, setType, weight, reps, dist, time, group, exNote} */
  function normalize(rows) {
    if (!rows.length) return { format: 'empty', sets: [] };
    const k = Object.keys(rows[0]);
    const has = c => k.includes(c);
    const lb = Store.data.settings.unit === 'lb';
    const toUnit = (kg) => (kg === '' || kg == null ? '' : String(Math.round((lb ? +kg * 2.20462 : +kg) * 100) / 100));
    // Our own CSV says which unit each weight is in: bring it into the current unit.
    const ownWeight = r => {
      const from = String(r.weight_unit || '').trim().toLowerCase();
      return H.convertWeight(r.weight || '', from === 'lb' || from === 'lbs' ? 'lb' : from === 'kg' ? 'kg' : Store.data.settings.unit, Store.data.settings.unit);
    };
    if (has('Exercise Name') && has('Set Order')) {
      return {
        format: 'Strong', sets: rows.map(r => {
          const start = parseDate(r.Date);
          return {
            workout: r['Workout Name'] || 'Workout', start, end: start + parseDuration(r.Duration) * 1000, notes: r['Workout Notes'] || '',
            exercise: r['Exercise Name'], setType: /^w/i.test(r['Set Order']) ? 'W' : /^d/i.test(r['Set Order']) ? 'D' : /^f/i.test(r['Set Order']) ? 'F' : 'N',
            weight: r.Weight && +r.Weight ? String(+r.Weight) : '', reps: r.Reps && +r.Reps ? String(+r.Reps) : '',
            dist: r.Distance && +r.Distance ? String(+r.Distance) : '', time: r.Seconds && +r.Seconds ? H.fmtClock(+r.Seconds) : '', exNote: r.Notes || '',
          };
        }),
      };
    }
    if (has('exercise_title') && has('start_time')) {
      const own = has('weight_unit');
      return {
        format: own ? 'Workout Tracker' : 'Hevy', sets: rows.map(r => ({
          workout: r.title || 'Workout', start: parseDate(r.start_time), end: parseDate(r.end_time), notes: r.description || '',
          exercise: r.exercise_title, group: r.superset_id || null, exNote: r.exercise_notes || '',
          setType: ({ warmup: 'W', dropset: 'D', failure: 'F' })[r.set_type] || 'N',
          weight: own ? ownWeight(r) : toUnit(r.weight_kg), reps: r.reps && +r.reps ? String(+r.reps) : '',
          dist: own ? (r.distance || '') : (r.distance_km && +r.distance_km ? String(+r.distance_km) : ''),
          time: r.duration_seconds && +r.duration_seconds ? H.fmtClock(+r.duration_seconds) : '',
        })),
      };
    }
    return { format: 'unknown', sets: [] };
  }

  /** Build sessions from normalized sets, using exercise mapping {csvName: exId}. Skips sessions already present. */
  function buildSessions(sets, mapping) {
    const byWorkout = new Map();
    sets.forEach(x => {
      if (isNaN(x.start)) return;
      const key = x.start + '|' + x.workout;
      if (!byWorkout.has(key)) byWorkout.set(key, { id: H.uid(), name: x.workout, workoutId: null, start: x.start, end: isNaN(x.end) || x.end <= x.start ? x.start + 3600000 : x.end, notes: x.notes, items: [], imported: true });
      const s = byWorkout.get(key);
      const exId = mapping[x.exercise];
      if (!exId) return;
      let it = s.items[s.items.length - 1];
      if (!it || it.exId !== exId) { it = { uid: H.uid(), exId, group: x.group || null, rest: Store.data.settings.defaultRest, note: x.exNote, sets: [] }; s.items.push(it); }
      it.sets.push({ uid: H.uid(), type: x.setType, weight: x.weight, reps: x.reps, time: x.time, dist: x.dist, rir: '', done: true, at: s.start });
    });
    const existing = Store.data.sessions;
    return [...byWorkout.values()].filter(s => s.items.length && !existing.some(e => Math.abs(e.start - s.start) < 60000 && e.name === s.name));
  }

  /** Full import flow: read file, map unknown exercise names, add sessions. */
  async function importFile(file) {
    const text = await file.text();
    const { format, sets } = normalize(parseCSV(text));
    if (format === 'unknown' || !sets.length) { UI.toast('Unrecognized CSV — export from Strong or Hevy, or this app'); return; }
    const before = H.clone(Store.data); // matching names below can add custom exercises: the safety copy must predate that
    const names = [...new Set(sets.map(x => x.exercise).filter(Boolean))];
    const mapping = {};
    const unknown = [];
    names.forEach(n => { const e = exactMatch(n); if (e) mapping[n] = e.id; else unknown.push(n); });
    if (unknown.length && !(await mapUnknown(unknown, mapping))) return;
    const sessions = buildSessions(sets, mapping);
    if (!sessions.length) { UI.toast('Nothing new to import — these workouts are already here'); return; }
    if (!(await UI.confirm(`Import ${sessions.length} workout${sessions.length === 1 ? '' : 's'} from ${format} (${H.fmtDate(Math.min(...sessions.map(s => s.start)))} – ${H.fmtDate(Math.max(...sessions.map(s => s.start)))})?`, { ok: 'Import', title: `Import from ${format}` }))) return;
    if (!(await safetyCopy('csv-import', before))) return;
    Store.data.sessions.push(...sessions);
    Store.save();
    UI.toast(`Imported ${sessions.length} workouts`, { action: 'Undo', onAction: restoreSafetyCopy });
    App.go('history');
  }

  /* ---------- safety copy before destructive actions ---------- */
  const REASONS = { unit: 'switching the weight unit', import: 'importing a backup', reset: 'deleting all data', 'csv-import': 'a CSV import', restore: 'restoring a safety copy' };
  const reasonText = r => REASONS[r] || r;

  /** Keep a copy of the data (default: current) before a destructive action. Resolves false if the user backs out. */
  async function safetyCopy(reason, data) {
    try {
      await Store.snapshot(reason, data);
    } catch (e) {
      console.error('Safety copy failed', e);
      return UI.confirm(`Couldn't save a safety copy of your data first (${e.message}). Continue anyway? Export a backup first if you're unsure.`, { ok: 'Continue anyway', danger: true, title: 'No safety copy' });
    }
    // the old safety copy is gone: so are the photos only it listed
    if (window.Photos) await Photos.prune().catch(e => console.error('Could not tidy up photos', e));
    return true;
  }

  /** The backup file's text: the data plus the photos' images (photoData). */
  async function backupText() {
    const photoData = window.Photos ? await Photos.exportData() : {};
    return JSON.stringify(Object.assign({}, Store.data, { photoData }), null, 2);
  }

  /** Remove the entry `id` from Store.data[key] (sessions, workouts, programs…) and show `msg` with Undo, which puts
   *  it back in its place. A small, targeted undo: unlike a safety copy it leaves the rest of the data and the
   *  safety copy alone. `onUndo(item, list)` can fix things up before it is saved. Returns the removed entry. */
  function removeWithUndo(key, id, msg, onUndo) {
    const data = Store.data, list = data[key], i = list.findIndex(x => x.id === id);
    if (i < 0) return null;
    const [item] = list.splice(i, 1);
    Store.save();
    UI.toast(msg, {
      action: 'Undo',
      onAction: () => {
        const now = Store.data[key];
        if (Store.data !== data || now.some(x => x.id === id)) return; // the data was replaced meanwhile
        now.splice(Math.min(i, now.length), 0, item);
        if (onUndo) onUndo(item, now);
        Store.save();
        App.refresh();
      },
    });
    return item;
  }

  /** Swap the current data with the safety copy (used by Undo toasts and Settings → Restore). */
  async function restoreSafetyCopy() {
    try {
      const snap = await Store.restoreSnapshot();
      UI.Timer.stop();
      App.applyTheme();
      UI.toast(`Restored your data from before ${reasonText(snap.reason)}`);
      App.go('');
    } catch (e) {
      UI.toast('Could not restore: ' + e.message);
    }
  }

  /** Ask how to map exercise names that don't match the library. Resolves true when done. */
  function mapUnknown(unknown, mapping) {
    return new Promise(res => {
      let done = false;
      const m = UI.modal({
        title: `Match ${unknown.length} exercise${unknown.length === 1 ? '' : 's'}`, wide: true,
        body: `<p class="muted small">These names aren't in the library. Pick the closest exercise, or keep it as a new custom exercise.</p>
          <div class="map-list">${unknown.map((n, i) => {
            const opts = bestMatches(n);
            return `<label class="field"><span>${esc(n)}</span><select data-map="${i}">
              <option value="__new">➕ Create “${esc(n)}” as custom</option>
              ${opts.map(([e, sc], k) => `<option value="${e.id}" ${k === 0 && sc >= 0.5 ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
            </select></label>`;
          }).join('')}</div>`,
        footer: `<button class="btn ghost" data-modal-close>Cancel</button><button class="btn primary" data-map-ok>Continue</button>`,
        onClose: () => { if (!done) res(false); },
      });
      m.el.querySelector('[data-map-ok]').onclick = () => {
        m.el.querySelectorAll('[data-map]').forEach(sel => {
          const n = unknown[+sel.dataset.map];
          if (sel.value === '__new') {
            const guess = bestMatches(n, 1)[0][0];
            const id = 'custom-' + H.uid();
            Store.data.customExercises.push({ id, name: n, primary: guess.primary.slice(), secondary: guess.secondary.slice(), equipment: guess.equipment, custom: true, description: 'Imported' });
            mapping[n] = id;
          } else mapping[n] = sel.value;
        });
        H.rebuildExIndex();
        done = true; m.close(); res(true);
      };
    });
  }

  window.DataIO = { parseCSV, exportCSV, importFile, normalize, buildSessions, safetyCopy, restoreSafetyCopy, reasonText, backupText, removeWithUndo };
})();
