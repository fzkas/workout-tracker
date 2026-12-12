import { H } from './calc.js';
import { Store } from './store.js';

/**
 * Session rules mutate the draft. The caller saves changes and handles UI feedback.
 * @typedef {object} WorkoutSet
 * @property {string} type N, W, D or F
 * @property {boolean} done
 * @property {string} weight
 * @property {string} reps
 * @property {string} time
 * @property {string} dist
 * @property {string} rir
 * @property {string} [tw] Target weight
 * @property {string} [tr] Target reps or rep range
 * @property {string} [tt] Target duration
 * @property {string} [td] Target distance
 * @property {string} [trir] Target reps in reserve
 * @property {number} [at] Completion time in milliseconds
 * @property {string[]} [pr] Personal records for this set
 *
 * @typedef {object} SessionItem
 * @property {string} exId
 * @property {string|null} [group] Superset identifier
 * @property {number} rest Seconds
 * @property {WorkoutSet[]} sets
 *
 * @typedef {object} Session
 * @property {string} id
 * @property {string} name
 * @property {number} start
 * @property {number|null} end
 * @property {SessionItem[]} items
 */

// The short keys are persisted in existing workout files.
const TARGET_FIELD = { weight: 'tw', reps: 'tr', time: 'tt', dist: 'td' };

/* ---------- starting sessions ---------- */
const blankSet = (type = 'N', target = {}) => ({
  uid: H.uid(), type, weight: '', reps: '', time: '', dist: '', rir: '', done: false,
  tw: target.weight || '', tr: target.reps || '', tt: target.time || '', td: target.dist || '', trir: target.rir || '',
});

/** Apply a progression suggestion to an item's working-set targets (keeps explicit template weights). */
function applySuggestion(item, keepWeights = false) {
  const first = item.sets.find(set => set.type !== 'W') || {};
  const suggestion = H.suggestNext(item.exId, first.tr);
  if (!suggestion) return item;
  item.sug = suggestion.note;
  item.sets.forEach(set => {
    if (set.type === 'W' || set.type === 'D') return;
    if (suggestion.weight != null && suggestion.weight !== '' && !(keepWeights && set.tw)) set.tw = suggestion.weight;
    if (suggestion.reps) set.tr = suggestion.reps;
    if (suggestion.time) set.tt = suggestion.time;
  });
  return item;
}

function makeItem(exId) {
  const previous = H.lastSetsFor(exId);
  const sets = previous ? previous.map(set => blankSet(set.type, set)) : [blankSet(), blankSet(), blankSet()];
  return applySuggestion({ uid: H.uid(), exId, group: null, rest: Store.data.settings.defaultRest, note: '', sets });
}

function fromTemplate(template, options = {}) {
  const session = {
    id: H.uid(), name: options.name || template.name, workoutId: template.id, start: Date.now(), end: null, notes: '',
    programId: options.programId || null, deload: !!options.deload,
    items: template.items.map(item => applySuggestion({
      uid: H.uid(), exId: item.exId, group: item.group, rest: item.rest, note: item.note || '',
      sets: item.sets.map(set => blankSet(set.type, set)),
    }, true)),
  };
  if (options.deload) deload(session);
  return session;
}

function fromSession(session) {
  return {
    id: H.uid(), name: session.name, workoutId: session.workoutId || null, start: Date.now(), end: null, notes: '',
    items: session.items.map(item => applySuggestion({ uid: H.uid(), exId: item.exId, group: item.group, rest: item.rest, note: item.note || '', sets: item.sets.map(set => blankSet(set.type, set)) })),
  };
}

function defaultName() {
  const hour = new Date().getHours();
  return hour < 5 ? 'Night Workout' : hour < 12 ? 'Morning Workout' : hour < 17 ? 'Afternoon Workout' : 'Evening Workout';
}

/* ---------- PRs ---------- */
/** Re-flag PRs for one exercise in the session, in the order the sets were completed. */
function recomputePRs(session, exId) {
  const completed = [];
  for (const item of session.items) {
    if (item.exId !== exId) continue;
    for (const set of item.sets) {
      if (set.done) completed.push(set);
      else delete set.pr;
    }
  }
  completed.sort((a, b) => (a.at || 0) - (b.at || 0));
  const seen = [];
  for (const set of completed) {
    const records = H.exerciseRecords(exId, { excludeId: session.id, extraSets: seen });
    const kinds = H.prKinds(set, exId, records);
    if (kinds.length) set.pr = kinds;
    else delete set.pr;
    seen.push(set);
  }
}

/** Previous set matching this one: warm-ups pair with previous warm-ups, working sets with working sets. */
function previousSetFor(previous, sets, setIndex) {
  if (!previous || !sets[setIndex]) return null;
  const isWarmup = sets[setIndex].type === 'W';
  const ordinal = sets.slice(0, setIndex).filter(set => (set.type === 'W') === isWarmup).length;
  return previous.filter(previousSet => (previousSet.type === 'W') === isWarmup)[ordinal] || null;
}

/** Deload: about half the working sets, ~90 % of the suggested weight. */
const deload = session => {
  session.items.forEach(item => {
    const workingSets = item.sets.filter(set => set.type !== 'W');
    const keep = Math.max(1, Math.ceil(workingSets.length / 2));
    let k = 0;
    item.sets = item.sets.filter(set => set.type === 'W' || k++ < keep);
    item.sets.forEach(set => { const weight = H.num(set.tw); if (weight) set.tw = String(Math.round(weight * 0.9 / 2.5) * 2.5); });
    item.sug = 'deload';
  });
  return session;
};

function makeSet(item, type) {
  const last = item.sets.filter(set => set.type !== 'W').slice(-1)[0];
  if (type === 'D') {
    const weight = H.num(last && (last.weight || last.tw));
    return blankSet('D', { weight: weight ? String(Math.round(weight * 0.8 * 2) / 2) : '', reps: last ? (last.reps || last.tr) : '' });
  }
  if (type === 'W') return blankSet('W');
  return blankSet(type, last ? { weight: last.weight || last.tw, reps: last.reps || last.tr, time: last.time || last.tt, dist: last.dist || last.td, rir: last.rir || last.trir } : {});
}

/**
 * Fill missing fields from targets or the previous workout before marking a set done.
 * @param {Session} session
 * @param {number} itemIndex
 * @param {number} setIndex
 * @returns {boolean} Whether the resulting set has the required fields
 */
function markSetDone(session, itemIndex, setIndex) {
  const item = session.items[itemIndex];
  const set = item.sets[setIndex];
  const exercise = H.ex(item.exId), exerciseType = H.exType(exercise), fields = H.typeFields(exerciseType);
  const previous = previousSetFor(H.lastSetsFor(item.exId, session.id), item.sets, setIndex);
  [fields.a, fields.b].forEach(field => {
    if (set[field] !== '' && set[field] != null) return;
    let value = set[TARGET_FIELD[field]] || (previous && previous[field]) || '';
    if (field === 'reps') value = String(value).split('-').pop();
    if (value !== '' && value !== '0') set[field] = String(value);
  });
  if (!H.setFilled(set, exerciseType)) return false;
  set.done = true;
  set.at = Date.now();
  recomputePRs(session, item.exId);
  return true;
}

/** Next set that isn't done yet: {i, j} or null. */
function nextSet(session) {
  for (const [i, item] of session.items.entries()) {
    const j = item.sets.findIndex(set => !set.done);
    if (j >= 0) return { i, j };
  }
  return null;
}

/**
 * @param {SessionItem} item
 * @param {number} barWeight
 */
function addWarmups(item, barWeight) {
  const first = item.sets.find(set => set.type !== 'W') || {};
  const workingWeight = H.num(first.weight || first.tw);
  const increment = H.num(Store.data.settings.increment) || (Store.data.settings.unit === 'lb' ? 5 : 2.5);
  const round = v => Math.round(v / increment) * increment;
  item.sets = item.sets.filter(set => set.type !== 'W' || set.done);
  const warmups = [];
  if (!workingWeight) warmups.push(blankSet('W', { reps: '10' }));
  else {
    if (barWeight && workingWeight > barWeight * 1.5) warmups.push(blankSet('W', { weight: String(barWeight), reps: '10' }));
    [[0.4, 8], [0.6, 5], [0.8, 3]].forEach(([fraction, reps]) => {
      const weight = round(workingWeight * fraction);
      if (weight > (barWeight || 0) && weight < workingWeight && !warmups.some(set => set.tw === String(weight))) warmups.push(blankSet('W', { weight: String(weight), reps: String(reps) }));
    });
  }
  item.sets = warmups.concat(item.sets);
  return { workingWeight, count: warmups.length };
}

export function normalizeGroups(items) {
  items.forEach((item, i) => {
    if (!item.group) return;
    const previous = items[i - 1], next = items[i + 1];
    if (!(previous && previous.group === item.group) && !(next && next.group === item.group)) item.group = null;
  });
}

function restSeconds(session, itemIndex, setIndex) {
  const item = session.items[itemIndex];
  if (item.sets[setIndex + 1]?.type === 'D') return 0;
  if (item.group && session.items[itemIndex + 1]?.group === item.group) return 0;
  return item.rest > 0 ? Number(item.rest) : 0;
}

function completedOnly(session) {
  const items = session.items.map(item => ({ ...item, sets: item.sets.filter(set => set.done) }))
    .filter(item => item.sets.length);
  normalizeGroups(items);
  return { ...session, items };
}

/**
 * @param {Session} session
 * @returns {Session} A history entry independent of the draft
 */
function finishSession(session) {
  const completed = completedOnly(H.clone(session));
  completed.end = Date.now();
  Store.data.sessions.push(completed);
  Store.data.active = null;
  return completed;
}

function replaceSession(session) {
  const index = Store.data.sessions.findIndex(saved => saved.id === session.id);
  if (index < 0) return false;
  Store.data.sessions[index] = completedOnly(session);
  return true;
}

export {
  TARGET_FIELD, makeItem, makeSet, fromTemplate, fromSession, defaultName, recomputePRs, previousSetFor,
  markSetDone, nextSet, addWarmups, restSeconds, finishSession, replaceSession,
};
