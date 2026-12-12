// Core training math in js/calc.js: parsing, volume, e1RM, PRs, progression, fatigue, streaks.
const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv, plain, HOUR, DAY } = require('./helpers');

const set = (weight, reps, extra = {}) => ({ type: 'N', weight: String(weight), reps: String(reps), rir: '', done: true, ...extra });
let n = 0;
const session = (start, items, extra = {}) => ({ id: 's' + ++n, name: 'W', start, end: start + HOUR, items, ...extra });
const item = (exId, sets) => ({ uid: 'u' + ++n, exId, group: null, rest: 90, sets });

async function setup(data = {}) {
  const env = await storeEnv();
  const { Store, H } = env.ctx;
  Object.assign(Store.data, data);
  return { Store, H };
}

test('num and parseTime accept the formats people type', async () => {
  const { H } = await setup();
  assert.equal(H.num('2,5'), 2.5);
  assert.equal(H.num('abc'), null);
  assert.equal(H.parseTime('1:30'), 90);
  assert.equal(H.parseTime('90'), 90);
  assert.equal(H.parseTime('1:02:00'), 3720);
  assert.equal(H.parseTime(''), null);
  assert.equal(H.parseTime('x'), null);
});

test('e1rm uses Epley, 1 rep is the weight itself, reps capped at 15', async () => {
  const { H } = await setup();
  assert.equal(H.e1rm(100, 1), 100);
  assert.equal(Math.round(H.e1rm(100, 10) * 100) / 100, 133.33);
  assert.equal(H.e1rm(100, 20), 150);
  assert.equal(H.e1rm(0, 5), 0);
});

test('exercise types come from the library', async () => {
  const { H } = await setup();
  assert.equal(H.exType(H.ex('bench-press-barbell')), 'wr');
  assert.equal(H.exType(H.ex('pull-up')), 'bw');
  assert.equal(H.exType(H.ex('plank')), 'dur');
  assert.equal(H.exType(H.ex('running')), 'dist');
});

test('sessionStats: only done sets count; warm-ups add volume but not working sets', async () => {
  const { H } = await setup();
  const s = session(Date.now() - HOUR, [item('bench-press-barbell', [
    set(60, 10, { type: 'W' }), set(100, 5), set(100, 5), set(100, 5, { done: false }),
  ])]);
  const st = H.sessionStats(s);
  assert.equal(st.sets, 2);
  assert.equal(st.volume, 600 + 500 + 500);
  assert.equal(st.reps, 20);
  assert.equal(st.exercises, 1);
});

test('bodyweight exercises use the latest body weight', async () => {
  const { H } = await setup({ measurements: [{ id: 'm1', date: '2026-01-01', weight: 70 }, { id: 'm2', date: '2026-02-01', weight: 80 }] });
  assert.equal(H.loadOf(set(10, 5), 'bw'), 90);
  assert.equal(H.loadOf(set(30, 5), 'assist'), 50);
  assert.equal(H.setVolume(set(0, 10), H.ex('pull-up')), 800);
});

test('muscleSets: primary muscle 1 set, secondary ½, warm-ups excluded', async () => {
  const { H } = await setup();
  const m = H.muscleSets([session(0, [item('bench-press-barbell', [set(60, 10, { type: 'W' }), set(100, 5), set(100, 5), set(100, 5)])])]);
  assert.equal(m.chest, 3);
  assert.equal(m.triceps, 1.5);
  assert.equal(m.front_delts, 1.5);
  assert.equal(m.quads, 0);
  assert.equal(H.groupSets([session(0, [item('bench-press-barbell', [set(100, 5)])])]).Chest, 1);
});

test('PR detection compares with earlier history', async () => {
  const t0 = Date.now() - 10 * DAY;
  const { H } = await setup({ sessions: [session(t0, [item('bench-press-barbell', [set(100, 5), set(90, 8)])])] });
  const recs = H.exerciseRecords('bench-press-barbell');
  const kinds = s => plain(H.prKinds(s, 'bench-press-barbell', recs));
  assert.deepEqual(kinds(set(105, 5)), ['Est. 1RM', 'Heaviest']);
  assert.deepEqual(kinds(set(100, 5)), []);
  assert.deepEqual(kinds(set(100, 6)), ['Est. 1RM']);
  assert.deepEqual(kinds(set(92, 8)), ['8-rep best']);
  assert.deepEqual(kinds(set(200, 5, { type: 'W' })), [], 'warm-ups are never PRs');
  const none = H.exerciseRecords('squat-barbell');
  assert.deepEqual(plain(H.prKinds(set(100, 5), 'squat-barbell', none)), [], 'no history, no PR');
});

test('prsBetween finds records set inside a date range', async () => {
  const t0 = Date.now() - 20 * DAY, t1 = Date.now() - 2 * DAY;
  const { H } = await setup({ sessions: [
    session(t0, [item('bench-press-barbell', [set(100, 5)])]),
    session(t1, [item('bench-press-barbell', [set(110, 5)])]),
  ] });
  const prs = H.prsBetween(Date.now() - 7 * DAY, Date.now());
  assert.equal(prs.length, 1);
  assert.equal(prs[0].exId, 'bench-press-barbell');
});

test('suggestNext: add weight after hitting the top of the range, otherwise reps', async () => {
  const last = sets => ({ sessions: [session(Date.now() - 3 * DAY, [item('bench-press-barbell', sets)])] });
  let { H, Store } = await setup(last([set(100, 8, { rir: '2' }), set(100, 8, { rir: '2' })]));
  assert.deepEqual(plain(H.suggestNext('bench-press-barbell', '6-8')), { weight: '102.5', reps: '6', note: '+2.5 kg' });

  Store.data.settings.unit = 'lb';
  assert.equal(H.suggestNext('bench-press-barbell', '6-8').weight, '105');

  Store.data.settings.progression = false;
  assert.equal(H.suggestNext('bench-press-barbell', '6-8'), null);

  ({ H } = await setup(last([set(100, 6, { rir: '0' }), set(100, 5, { rir: '0' })])));
  assert.deepEqual(plain(H.suggestNext('bench-press-barbell', '6-8')), { weight: '100', reps: '6', note: 'repeat' });

  ({ H } = await setup(last([set(100, 6, { rir: '2' }), set(100, 6, { rir: '2' })])));
  assert.deepEqual(plain(H.suggestNext('bench-press-barbell', '6-8')), { weight: '100', reps: '7', note: '+1 rep' });

  assert.equal(H.suggestNext('squat-barbell', '5'), null, 'no history, no suggestion');
});

test('fatigue: 8 sets = 100 %, halves every 18 h on the curve, straight 72 h line without it', async () => {
  const end = Date.now() - 10 * DAY;
  const eight = Array.from({ length: 8 }, () => set(100, 5));
  const s = session(end - HOUR, [item('bench-press-barbell', eight)]);
  s.end = end;
  const { H, Store } = await setup({ sessions: [s] });
  Object.assign(Store.data.settings, { fatigueNovelty: false, fatigueStretch: false });

  assert.equal(H.muscleFatigue(end).chest, 100);
  assert.equal(H.muscleFatigue(end + 18 * HOUR).chest, 50);
  assert.equal(H.muscleFatigue(end + 36 * HOUR).chest, 25);
  assert.equal(H.muscleFatigue(end + 18 * HOUR).triceps, 25, 'secondary muscles get half');
  assert.equal(H.muscleRecovery(end).readyIn.chest, 32, 'first full hour below the 30 % line');

  Store.data.settings.fatigueCurve = false;
  assert.equal(H.muscleFatigue(end + 36 * HOUR).chest, 50);
  assert.equal(H.muscleFatigue(end + 72 * HOUR).chest, 0);
});

test('fatigue: an exercise new in the last 4 weeks counts 1.5×', async () => {
  const end = Date.now() - 30 * DAY;
  const four = () => Array.from({ length: 4 }, () => set(100, 5));
  const recent = session(end - HOUR, [item('bench-press-barbell', four())]);
  recent.end = end;
  const { H, Store } = await setup({ sessions: [recent] });
  Object.assign(Store.data.settings, { fatigueStretch: false });
  assert.equal(H.muscleFatigue(end).chest, 75, 'first time: 4 × 12.5 × 1.5');

  Store.data.sessions.push(session(end - 10 * DAY, [item('bench-press-barbell', four())]));
  assert.equal(H.muscleFatigue(end).chest, 50, 'done 10 days earlier: normal load');
});

test('weekStreak counts consecutive weeks with a workout', async () => {
  const now = Date.now();
  const { H, Store } = await setup();
  const wk = k => +H.addDays(H.startOfWeek(new Date(now)), -7 * k) + 10 * HOUR;
  assert.equal(H.weekStreak(), 0);
  Store.data.sessions = [session(wk(1), []), session(wk(2), []), session(wk(4), [])];
  assert.equal(H.weekStreak(), 2, 'this week is still open, so the streak counts from last week; the gap at week 3 ends it');
  Store.data.sessions.push(session(Math.min(now, wk(0) + HOUR), []));
  assert.equal(H.weekStreak(), 3);
});

test('bmi converts units', async () => {
  const { H, Store } = await setup({ measurements: [{ id: 'm', date: '2026-01-01', weight: 80, height: 180 }] });
  assert.equal(Math.round(H.bmi() * 100) / 100, 24.69);
  Store.data.settings.unit = 'lb';
  Store.data.measurements[0].weight = 176.37;
  assert.equal(Math.round(H.bmi() * 10) / 10, 24.7);
});

test('calendar days keep local midnight across both Budapest clock changes', async () => {
  const { H } = await setup();
  for (const [date, next, hours] of [['2026-03-29', '2026-03-30', 23], ['2026-10-25', '2026-10-26', 25]]) {
    const start = H.parseDay(date);
    const end = H.addDays(start, 1);
    assert.equal(H.dayKey(end), next);
    assert.equal(end.getHours(), 0);
    assert.equal(+H.startOfWeek(end), +end);
    assert.equal(+H.addDays(end, -1), +start);
    if (process.env.TZ === 'Europe/Budapest') assert.equal((end - start) / HOUR, hours);
  }
});
