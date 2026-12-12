import { H } from './calc.js';
import { Store } from './store.js';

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
// Mark guarded exports so old Rise and third-party files keep literal apostrophes.
function cell(value) {
  let text = String(value ?? '');
  const numeric = /^-?\d+(?:[.,]\d+)?$/.test(text);
  if (!numeric && (/^\s*[=+@＝＋－＠'-]/u.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text;
  return /[",\r\n;]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

/* ---------- export ---------- */
const SET_TYPE_NAME = { N: 'normal', W: 'warmup', D: 'dropset', F: 'failure' };
function exportCSV() {
  const head = ['title', 'start_time', 'end_time', 'description', 'exercise_title', 'superset_id', 'exercise_notes', 'set_index', 'set_type', 'weight', 'weight_unit', 'reps', 'distance', 'distance_unit', 'duration_seconds', 'rise_text_encoding'];
  const lines = [head.join(',')];
  H.sortedSessions().slice().reverse().forEach(s => s.items.forEach(it => {
    const e = H.ex(it.exId);
    it.sets.forEach((x, j) => lines.push([
      s.name, new Date(s.start).toISOString(), new Date(s.end || s.start).toISOString(), s.notes || '', e.name, it.group || '', it.note || '',
      j, SET_TYPE_NAME[x.type] || 'normal', x.weight || '', Store.data.settings.unit, x.reps || '', x.dist || '', Store.data.settings.length === 'in' ? 'mi' : 'km', H.parseTime(x.time) || '', 'quoted-v1',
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
    const text = (row, key) => {
      const value = row[key] || '';
      return own && row.rise_text_encoding === 'quoted-v1' ? value.replace(/^'/, '') : value;
    };
    return {
      format: own ? 'Rise' : 'Hevy', sets: rows.map(r => ({
        workout: text(r, 'title') || 'Workout', start: parseDate(r.start_time), end: parseDate(r.end_time), notes: text(r, 'description') || '',
        exercise: text(r, 'exercise_title'), group: text(r, 'superset_id') || null, exNote: text(r, 'exercise_notes') || '',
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

export { parseCSV, exportCSV, normalize, buildSessions, exactMatch, bestMatches };
