// Count repeated work instead of relying on machine-dependent timing thresholds.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, storeEnv, plain } = require('./helpers');

test('measurement lookups share a sort, respect cutoffs and refresh after edits', async () => {
  const { H, Store } = (await storeEnv()).ctx;
  let copies = 0;
  const ms = Store.data.measurements = [{ date: '2026-03-01', weight: 75 }, { date: '2026-01-01', weight: 70 }];
  ms.slice = function () { copies++; return Array.from(this); };
  assert.equal(H.latestMeasure('weight', '2026-02-01').weight, 70);
  H.sortedMeasurements().reverse();
  assert.equal(H.setVolume({ reps: 2 }, { type: 'bw' }), 150);
  assert.equal(copies, 1);
  ms.push({ date: '2026-03-01', weight: 76 });
  assert.equal(H.latestMeasure('weight').weight, 76);
  ms[0].date = '2026-04-01';
  Store.save();
  assert.equal(H.latestMeasure('weight').weight, 75);
  Store.data.measurements = ms.map(m => ({ ...m, weight: 80 }));
  assert.equal(H.latestMeasure('weight').weight, 80);
});

test('weekly charts group unsorted workouts once, including empty weeks and local Monday boundaries', async () => {
  const { H, Views } = (await appEnv({ files: ['js/views/stats.js'] })).ctx;
  const from = new Date(2026, 2, 23);
  let reads = 0;
  const ss = [21, 7, 0, 6].map(day => ({ get start() { reads++; return +H.addDays(from, day); } }));
  const rows = Views.stats.weeklySeries(ss, from, H.addDays(from, 28), group => group.length);
  assert.deepEqual(plain(rows.map(r => r.value)), [2, 1, 0, 1]);
  assert.ok(reads <= ss.length);
});

test('dashboard recovery skips sets too old to affect novelty', async () => {
  const { H, Store } = (await storeEnv()).ctx;
  const now = Date.now();
  let reads = 0;
  Store.data.sessions = [0, 90].map(days => ({
    start: now - days * 86400000, get items() { if (days) reads++; return []; },
  }));
  H.muscleRecovery(now);
  assert.equal(reads, 0);
});

test('routine list finds latest workouts in a single pass', async () => {
  const { Store, Views, H } = (await appEnv({ files: ['js/views/workouts.js'] })).ctx;
  let reads = 0;
  Store.data.workouts = ['a', 'b', 'c'].map(id => ({ id, name: id, items: [] }));
  Store.data.sessions = [9, 2].map(day => ({ start: +new Date(2026, 1, day), get workoutId() { reads++; return 'a'; } }));
  const html = Views.workouts.render([]);
  assert.ok(html.includes('Last: ' + H.fmtDate(new Date(2026, 1, 9), { month: 'short', day: 'numeric' })));
  assert.equal(reads, 2);
});

test('report computes previous muscle groups only once', async () => {
  const { Store, Views, H } = (await appEnv({ realUI: true, files: ['js/views/stats.js', 'js/views/report.js'] })).ctx;
  Store.data.sessions = [{ start: +new Date(2026, 1, 1), end: +new Date(2026, 1, 2), items: [] }];
  let calls = 0;
  const groupSets = H.groupSets;
  H.groupSets = ss => { calls++; return groupSets(ss); };
  Views.report.render(['2026-03']);
  assert.equal(calls, 2);
});

test('countdown ticks preserve the controls and update only progress and time', async () => {
  const env = await storeEnv();
  await env.load('js/ui.js');
  const timer = env.ctx.UI.Timer, bar = env.document.getElementById('timerbar');
  const progress = { style: {} }, time = {};
  bar.querySelector = s => s === '.tb-progress' ? progress : time;
  let writes = 0;
  Object.defineProperty(bar, 'innerHTML', { set() { writes++; } });
  timer.start(60);
  timer.end -= 15000;
  timer.tick();
  assert.equal(writes, 1);
  assert.equal(time.textContent, '0:45');
  assert.ok(parseFloat(progress.style.width) >= 25);
  timer.togglePause();
  timer.tick();
  assert.equal(writes, 2);
  timer.stop();
});

test('all-time statistics reuse the exercise history until a save', async () => {
  const { Store, App, Views } = (await appEnv({ realUI: true, files: ['js/views/stats.js'] })).ctx;
  let reads = 0;
  const start = Date.now() - 60000;
  const set = { done: true, weight: 20, reps: 10, get time() { reads++; return ''; } };
  Store.data.sessions = [{ start, end: start + 50000, items: [{ exId: 'bench-press-barbell', sets: [set] }] }];
  App.refresh = () => {};
  App.actions['stats-period']({ dataset: { k: 'all' } });
  const html = Views.stats.render();
  const first = reads;
  assert.equal(Views.stats.render(), html);
  assert.equal(reads, first);
  set.weight = 30;
  Store.save();
  assert.notEqual(Views.stats.render(), html);
});

test('measure all pills before writing positions to avoid repeated layout', async () => {
  const env = await appEnv();
  const events = [];
  const bars = [0, 1].map(() => {
    const pill = { style: { set width(v) { events.push('write'); } } };
    return {
      classList: { add() {}, contains: c => c === 'seg' }, offsetWidth: 100,
      querySelector: s => s.includes('slide-ind') ? pill : { get offsetWidth() { events.push('read'); return 40; } },
    };
  });
  env.document.querySelectorAll = () => bars;
  env.fire('window', 'resize');
  assert.deepEqual(events, ['read', 'read', 'write', 'write']);
});

test('paused timer stops its interval, resumes once and still accepts time adjustments', async () => {
  const env = await storeEnv();
  const running = new Set();
  env.ctx.setInterval = fn => { running.add(fn); return fn; };
  env.ctx.clearInterval = fn => running.delete(fn);
  env.document.getElementById('timerbar').querySelector = () => ({ style: {} });
  await env.load('js/ui.js');
  const timer = env.ctx.UI.Timer;
  timer.start(90);
  timer.togglePause();
  assert.equal(running.size, 0);
  const remaining = timer.remaining();
  timer.add(15);
  assert.equal(timer.remaining(), remaining + 15);
  timer.togglePause();
  assert.equal(running.size, 1);
  timer.stop();
  assert.equal(running.size, 0);
});

test('session totals read each set list once, including warm-ups and unfinished sets', async () => {
  const { H } = (await storeEnv()).ctx;
  let reads = 0;
  const item = { exId: 'bench-press-barbell', get sets() {
    reads++;
    return [{ done: true, type: 'W', weight: 10, reps: 5 }, { done: false, weight: 100, reps: 2 }];
  } };
  assert.deepEqual(plain(H.sessionStats({ items: [item], start: 100, end: 1100 })),
    { volume: 50, sets: 0, reps: 5, exercises: 1, duration: 1 });
  assert.equal(reads, 1);
});

test('exercise library reads thumbnail colors once per render and picks up a new theme', async () => {
  const { ctx } = await appEnv({ realUI: true, files: ['js/views/exercises.js'] });
  let reads = 0, color = 'red';
  ctx.getComputedStyle = () => { reads++; return { getPropertyValue: () => color }; };
  const page = ctx.Views.exercises.render([]);
  assert.equal(reads, 1);
  color = 'blue';
  assert.ok(page !== ctx.Views.exercises.render([]));
  assert.equal(reads, 2);
});

async function dialogEnv() {
  const env = await appEnv({ realUI: true });
  const { document, ctx } = env;
  ctx.MutationObserver = class { observe() {} };
  const modal = document.createElement(), wrap = document.createElement();
  wrap.querySelector = () => modal;
  modal.querySelector = s => document.getElementById(s);
  document.createElement = () => wrap;
  modal.addEventListener = (name, fn) => { if (name === 'click') env.click = selector => fn({ target: {
    closest: s => s === selector ? { getAttribute: () => env.id } : null,
  } }); };
  return env;
}

test('exercise selection updates duplicate rows and numbering without replacing the list', async () => {
  const env = await dialogEnv();
  const list = env.document.getElementById('.picker-list');
  let writes = 0;
  Object.defineProperty(list, 'innerHTML', { set() { writes++; } });
  const checks = [{}, {}, {}];
  const rows = ['a', 'b', 'a'].map((id, i) => ({
    ...env.document.getElementById('row' + i), dataset: { pick: id }, querySelector: () => checks[i],
  }));
  list.querySelectorAll = () => rows;
  const result = env.ctx.UI.pickExercises();
  for (const id of ['a', 'b']) { env.id = id; env.click('[data-pick]'); }
  assert.equal(writes, 1);
  assert.deepEqual(checks.map(c => c.textContent), ['1', '2', '1']);
  env.id = 'a';
  env.click('[data-pick]');
  assert.deepEqual(checks.map(c => c.textContent), ['', '1', '']);
  env.click('[data-ok]');
  assert.deepEqual(plain(await result), ['b']);
});

test('stopwatch ticks leave the lap list intact', async () => {
  const env = await dialogEnv();
  let tick, writes = 0;
  env.ctx.setInterval = fn => { tick = fn; };
  const laps = env.document.getElementById('[data-sw-laps]');
  Object.defineProperty(laps, 'innerHTML', { set() { writes++; } });
  env.ctx.UI.timerModal();
  env.click('[data-sw-toggle]');
  const before = writes;
  tick();
  assert.equal(writes, before);
});

test('line chart dates reuse the shared formatter and retain localized labels', async () => {
  const { ctx } = await appEnv({ realUI: true });
  const fmt = ctx.H.fmtDate;
  let calls = 0;
  ctx.H.fmtDate = (...args) => { calls++; return fmt(...args); };
  const t = +new Date(2026, 0, 7);
  const html = ctx.Charts.line([{ t, v: 50 }, { t: t + 86400000, v: 52 }]);
  assert.ok(calls > 0);
  assert.ok(html.includes(new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })));
});
