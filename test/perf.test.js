// Phase 5 speed-ups must not change results: cached history math is dropped when the data changes, live/edited
// sessions are never cached, num() and the cached formatters give the old results, and History draws in pages.
const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv, appEnv, plain } = require('./helpers');

const BENCH = 'bench-press-barbell';
const sess = (id, start, weight, reps = '5') => ({ id, name: 'S' + id, start, end: start + 3600e3, items: [{ uid: 'u' + id, exId: BENCH, sets: [{ type: 'N', weight, reps, done: true }] }] });
const data = () => ({ version: 1, workouts: [], measurements: [], sessions: [sess('a', 1000, '100'), sess('b', 5000, '110')] });

async function store() {
  const env = await storeEnv({ storage: { 'workout-tracker-v1': JSON.stringify(data()) } });
  env.ctx.Store.load();
  return env.ctx;
}

test('cached stats, order and records follow saved changes', async () => {
  const { Store, H } = await store();
  const [a] = Store.data.sessions;
  assert.equal(H.sessionStats(a).volume, 500);
  assert.equal(H.exerciseRecords(BENCH).load.value, 110);
  a.items[0].sets[0].weight = '200';
  Store.save();
  assert.equal(H.sessionStats(a).volume, 1000, 'stats recomputed after save');
  assert.equal(H.exerciseRecords(BENCH).load.value, 200, 'records recomputed after save');
});

test('a session pushed but not yet saved is seen at once', async () => {
  const { Store, H } = await store();
  assert.equal(H.sortedSessions().map(s => s.id).join(), 'b,a');
  Store.data.sessions.push(sess('c', 9000, '120'));
  assert.equal(H.sortedSessions().map(s => s.id).join(), 'c,b,a');
  assert.equal(H.exerciseRecords(BENCH).load.value, 120);
});

test('the workout in progress and a copy being edited are never cached', async () => {
  const { Store, H } = await store();
  const live = { ...sess('live', 9000, '50'), end: null };
  assert.equal(H.sessionStats(live).volume, 250);
  live.items[0].sets[0].weight = '60';
  assert.equal(H.sessionStats(live).volume, 300, 'no save needed');
  const editing = H.clone(Store.data.sessions[0]);
  assert.equal(H.sessionStats(editing).volume, 500);
  editing.items[0].sets[0].weight = '90';
  assert.equal(H.sessionStats(editing).volume, 450, 'an edited copy is not a stored session');
});

test('callers get copies: changing a result does not change the cache', async () => {
  const { H } = await store();
  H.sortedSessions().reverse();
  assert.equal(H.sortedSessions()[0].id, 'b');
  const r = H.exerciseRecords(BENCH, { extraSets: [{ type: 'N', weight: '150', reps: '1' }] });
  assert.equal(r.load.value, 150);
  assert.equal(H.exerciseRecords(BENCH).load.value, 110, 'extra sets do not leak into the cached records');
  H.sessionStats(H.sortedSessions()[0]).volume = 0;
  assert.equal(H.sessionStats(H.sortedSessions()[0]).volume, 550);
});

test('num() gives the same results as before for every kind of input', async () => {
  const { H } = await store();
  const old = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
  for (const v of ['82,5', '82.5', '100', ' 7 ', '', 'abc', '1,2,3', '-3', '0', 0, 12.5, NaN, Infinity, null, undefined, true, '5kg', '1e3'])
    assert.equal(H.num(v), old(v), JSON.stringify(v));
});

test('cached formatters give the same text as toLocale*String', async () => {
  const { H } = await store();
  for (const [n, d] of [[1234.567, 0], [1234.567, 2], [0.5, 1], [1e6, 2]]) assert.equal(H.fmtNum(n, d), n.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: 0 }));
  const t = Date.UTC(2026, 2, 1, 17, 5);
  for (const o of [undefined, { month: 'short' }, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }])
    assert.equal(H.fmtDate(t, o), new Date(t).toLocaleDateString(undefined, o || { month: 'short', day: 'numeric', year: 'numeric' }));
  assert.equal(H.fmtTime(t), new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }));
});

test('History draws the newest workouts in whole months, and "Show older" adds more', async () => {
  const DAY = 864e5, now = Date.UTC(2026, 11, 1);
  const many = Array.from({ length: 150 }, (_, i) => sess('s' + i, now - i * DAY, '100')); // ~5 months, ~30 a month
  const env = await appEnv({ storage: { 'workout-tracker-v1': JSON.stringify({ version: 1, workouts: [], sessions: many }) },
    files: ['js/views/dashboard.js', 'js/views/history.js'], views: {} });
  const { ctx } = env;
  const rows = () => (env.view.innerHTML.match(/class="session-row"/g) || []).length;
  ctx.location.hash = '#/history'; ctx.App.render();
  const first = rows();
  assert.ok(first >= 60 && first < 150, `first page: ${first} rows`);
  assert.match(env.view.innerHTML, new RegExp(`Show older workouts \\(${150 - first} more\\)`));
  ctx.App.actions['hist-more']();
  assert.ok(rows() > first);
  ctx.App.actions['hist-more']();
  assert.equal(rows(), 150);
  assert.doesNotMatch(env.view.innerHTML, /Show older/);
  ctx.App.inputs['hist-q']({ value: 'S1' }); // searching starts from the first page again
  assert.ok(rows() <= 150);
});
