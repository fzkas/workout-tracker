// Loading, saving and safety copies in js/store.js, in browser mode and with a desktop/phone adapter.
const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv, plain, settle } = require('./helpers');

const KEY = 'workout-tracker-v1';
const good = (extra = {}) => JSON.stringify({ version: 1, workouts: [], sessions: [{ id: 'a', name: 'Old', start: 1, end: 2, items: [] }], measurements: [], ...extra });

/** A fake window.desktop (Electron preload / Android adapter) that records what it is asked to do. */
function fakeDesktop({ text = null, loadError = null } = {}) {
  const d = {
    saved: [], aside: [], snapshot: null,
    async load() { if (loadError) throw loadError; return text; },
    save(t) { d.saved.push(t); return Promise.resolve(true); },
    saveSync(t) { d.saved.push(t); return true; },
    async keepAside(t) { d.aside.push(t); },
    async saveSnapshot(t) { d.snapshot = t; },
    async loadSnapshot() { return d.snapshot; },
  };
  return d;
}

/* ---------- #1: data that can't be read is never overwritten ---------- */

test('browser: damaged saved data blocks saving and keeps the original', async () => {
  const env = await storeEnv({ storage: { [KEY]: '{"sessions": [' } });
  const { Store } = env.ctx;
  assert.ok(Store.loadError, 'the failure is reported');
  assert.equal(Store.loadError.raw, '{"sessions": [');
  Store.data.workouts.push({ id: 'x' });
  Store.save();
  assert.equal(env.localStorage.getItem(KEY), '{"sessions": [', 'the original is untouched after a save');
});

test('valid JSON with the wrong shape is treated as unreadable too', async () => {
  for (const bad of ['null', '[]', '"text"', '{"sessions": {}}', '{"settings": [1]}']) {
    const env = await storeEnv({ storage: { [KEY]: bad } });
    assert.ok(env.ctx.Store.loadError, bad);
  }
});

test('browser: Start fresh keeps the unreadable data under its own key, then saving works again', async () => {
  const env = await storeEnv({ storage: { [KEY]: 'garbage' } });
  const { Store } = env.ctx;
  await Store.clearLoadError();
  assert.equal(Store.loadError, null);
  const aside = env.localStorage.keys().find(k => k.startsWith(KEY + '.unreadable-'));
  assert.ok(aside, 'kept aside');
  assert.equal(env.localStorage.getItem(aside), 'garbage');
  Store.reset();
  assert.equal(JSON.parse(env.localStorage.getItem(KEY)).sessions.length, 0);
});

test('desktop: damaged file blocks saving, even when the window closes', async () => {
  const desktop = fakeDesktop({ text: 'not json' });
  const env = await storeEnv({ desktop });
  const { Store } = env.ctx;
  await Store.init();
  assert.ok(Store.loadError);
  Store.save();
  env.fire('window', 'beforeunload');
  env.document.hidden = true;
  env.fire('document', 'visibilitychange');
  await Store.flushNow();
  assert.deepEqual(desktop.saved, []);
});

test('desktop: a read error (not "no file yet") blocks saving instead of starting empty', async () => {
  const desktop = fakeDesktop({ loadError: new Error('EACCES: permission denied') });
  const env = await storeEnv({ desktop });
  const { Store } = env.ctx;
  await Store.init();
  assert.match(Store.loadError.message, /EACCES/);
  assert.equal(Store.loadError.raw, null);
  Store.save();
  await Store.flushNow();
  assert.deepEqual(desktop.saved, []);
});

test('desktop: Start fresh hands the unreadable data to keepAside; if that fails it stops unless forced', async () => {
  const desktop = fakeDesktop({ text: '{oops' });
  const env = await storeEnv({ desktop });
  const { Store } = env.ctx;
  await Store.init();
  desktop.keepAside = async () => { throw new Error('disk full'); };
  await assert.rejects(Store.clearLoadError(), /disk full/);
  assert.ok(Store.loadError, 'still blocked');
  await Store.clearLoadError({ force: true });
  assert.equal(Store.loadError, null);

  const d2 = fakeDesktop({ text: '{oops' });
  const env2 = await storeEnv({ desktop: d2 });
  await env2.ctx.Store.init();
  await env2.ctx.Store.clearLoadError();
  assert.deepEqual(d2.aside, ['{oops']);
});

test('first launch (no data yet) is not an error', async () => {
  const env = await storeEnv();
  assert.equal(env.ctx.Store.loadError, null);
  const desktop = fakeDesktop({ text: null });
  const env2 = await storeEnv({ desktop });
  await env2.ctx.Store.init();
  assert.equal(env2.ctx.Store.loadError, null);
  env2.ctx.Store.save();
  await env2.ctx.Store.flushNow();
  assert.equal(desktop.saved.length, 1);
});

/* ---------- #10: schema version ---------- */

test('data from a newer app version is refused and not overwritten', async () => {
  const newer = good({ version: 2 });
  const env = await storeEnv({ storage: { [KEY]: newer } });
  assert.match(env.ctx.Store.loadError.message, /newer version/);
  env.ctx.Store.save();
  assert.equal(env.localStorage.getItem(KEY), newer);
});

test('data without a version is read as version 1; loaded data is stamped with the current version', async () => {
  const env = await storeEnv({ storage: { [KEY]: JSON.stringify({ workouts: [], sessions: [] }) } });
  assert.equal(env.ctx.Store.loadError, null);
  assert.equal(env.ctx.Store.data.version, 1);
  assert.throws(() => env.ctx.Store.validate({ version: 'x' }), /Unknown data version/);
  assert.throws(() => env.ctx.Store.validate({ version: 3 }), /newer version/);
});

test('a failed apply() leaves the current data alone', async () => {
  const env = await storeEnv({ storage: { [KEY]: good() } });
  const { Store } = env.ctx;
  assert.throws(() => Store.replace({ version: 9 }));
  assert.equal(Store.data.sessions[0].name, 'Old');
});

/* ---------- #2: safety copy ---------- */

test('browser: snapshot + restore swaps current data and the copy, so a restore can be undone', async () => {
  const env = await storeEnv({ storage: { [KEY]: good() } });
  const { Store } = env.ctx;
  await Store.snapshot('import');
  Store.replace({ version: 1, workouts: [], sessions: [] });
  assert.equal(Store.data.sessions.length, 0);

  const snap = await Store.restoreSnapshot();
  assert.equal(snap.reason, 'import');
  assert.equal(Store.data.sessions[0].name, 'Old', 'old data is back');
  assert.equal(JSON.parse(env.localStorage.getItem(KEY)).sessions[0].name, 'Old', 'and saved');
  assert.equal((await Store.loadSnapshot()).data.sessions.length, 0, 'the replaced data is now the safety copy');
  assert.equal((await Store.loadSnapshot()).reason, 'restore');
});

test('snapshot can store data captured earlier', async () => {
  const env = await storeEnv({ storage: { [KEY]: good() } });
  const { Store, H } = env.ctx;
  const before = H.clone(Store.data);
  Store.data.sessions = [];
  await Store.snapshot('csv-import', before);
  assert.equal((await Store.loadSnapshot()).data.sessions.length, 1);
});

test('desktop: the safety copy goes through the adapter', async () => {
  const desktop = fakeDesktop({ text: good() });
  const env = await storeEnv({ desktop });
  const { Store } = env.ctx;
  await Store.init();
  await Store.snapshot('reset');
  assert.equal(JSON.parse(desktop.snapshot).data.sessions[0].name, 'Old');
  Store.reset();
  await Store.restoreSnapshot();
  assert.equal(Store.data.sessions[0].name, 'Old');
});

test('restoring a damaged or missing safety copy changes nothing', async () => {
  const env = await storeEnv({ storage: { [KEY]: good(), [KEY + '.before-change']: JSON.stringify({ reason: 'x', at: 1, data: { version: 99 } }) } });
  const { Store } = env.ctx;
  await assert.rejects(Store.restoreSnapshot(), /newer version/);
  assert.equal(Store.data.sessions[0].name, 'Old');
  env.localStorage.removeItem(KEY + '.before-change');
  await assert.rejects(Store.restoreSnapshot(), /no safety copy/);
});

test('no snapshot is taken of empty placeholder data while the saved data is unreadable', async () => {
  const env = await storeEnv({ storage: { [KEY]: 'garbage' } });
  await assert.rejects(env.ctx.Store.snapshot('import'));
});

/* ---------- #16: number settings ---------- */

test('checkSetting accepts sensible numbers and rejects the rest', async () => {
  const { H } = (await storeEnv()).ctx;
  const v = (k, raw, s) => plain(H.checkSetting(k, raw, s));
  assert.deepEqual(v('increment', '1,25'), { value: '1.25' });
  assert.deepEqual(v('increment', ' '), { value: '' }, 'blank = default');
  for (const bad of ['abc', '-2.5', '0', '1e3', '101']) assert.ok(v('increment', bad).error, bad);
  assert.deepEqual(v('barWeight', '15'), { value: '15' });
  assert.deepEqual(v('volMin', '12', { volMin: 10, volMax: 20 }), { value: 12 });
  for (const bad of ['', '2.5', '0', 'x']) assert.ok(v('volMin', bad).error, bad);
  assert.ok(v('volMin', '25', { volMin: 10, volMax: 20 }).error, 'min must stay below max');
  assert.ok(v('volMax', '8', { volMin: 10, volMax: 20 }).error, 'max must stay above min');
});

test('invalid number settings already saved are reset to defaults on load', async () => {
  const env = await storeEnv({ storage: { [KEY]: good({ settings: { increment: 'abc', barWeight: '-5', volMin: '30', volMax: '12', unit: 'lb' } }) } });
  const s = env.ctx.Store.data.settings;
  assert.equal(s.increment, '');
  assert.equal(s.barWeight, '');
  assert.equal(s.volMin, 10);
  assert.equal(s.volMax, 20);
  assert.equal(s.unit, 'lb', 'other settings untouched');
});

/* ---------- #18: pending changes are written when the app is hidden ---------- */

test('desktop/phone: hiding the app writes pending changes at once; flushNow resolves after the write', async () => {
  const desktop = fakeDesktop({ text: good() });
  let finish;
  desktop.save = t => { desktop.saved.push(t); return new Promise(r => (finish = r)); };
  const env = await storeEnv({ desktop });
  const { Store } = env.ctx;
  await Store.init();
  Store.data.sessions[0].name = 'New';
  Store.save();
  assert.equal(desktop.saved.length, 0, 'normally saves are batched (300 ms)');

  env.document.hidden = true;
  env.fire('document', 'visibilitychange');
  assert.equal(desktop.saved.length, 1, 'written as soon as the app is hidden');
  assert.equal(JSON.parse(desktop.saved[0]).sessions[0].name, 'New');

  let flushed = false;
  Store.flushNow().then(() => (flushed = true));
  await settle();
  assert.equal(flushed, false, 'flushNow waits for the write in progress');
  finish(true);
  await settle();
  assert.equal(flushed, true);
});

test('desktop: a failed write is reported to the user', async () => {
  const desktop = fakeDesktop({ text: good() });
  desktop.save = () => Promise.reject(new Error('disk full'));
  const env = await storeEnv({ desktop });
  await env.ctx.Store.init();
  env.ctx.Store.save();
  await env.ctx.Store.flushNow();
  assert.deepEqual(env.toasts, ['Could not save your data to disk']);
});

test('browser: if storage is full, the safety copy makes way for the data', async () => {
  const env = await storeEnv({ storage: { [KEY]: good() } });
  const { Store } = env.ctx;
  await Store.snapshot('import');
  // a quota that fits the data or the safety copy, not both
  const ls = env.localStorage, setItem = ls.setItem, size = () => ls.keys().reduce((a, k) => a + ls.getItem(k).length, 0);
  const quota = Math.round(1.5 * JSON.stringify(Store.data).length);
  ls.setItem = (k, v) => {
    const old = ls.getItem(k);
    if (size() - (old ? old.length : 0) + String(v).length > quota) throw new Error('QuotaExceededError');
    setItem(k, v);
  };
  Store.data.sessions.push({ id: 'b', name: 'New', start: 3, end: 4, items: [] });
  Store.save();
  assert.equal(JSON.parse(ls.getItem(KEY)).sessions.length, 2, 'data saved');
  assert.equal(ls.getItem(KEY + '.before-change'), null, 'safety copy dropped');
  assert.match(env.toasts.at(-1), /safety copy was removed/);
});

test('malformed nested entries are rejected before replacing any data', async () => {
  const { ctx: { Store } } = await storeEnv({ storage: { [KEY]: good() } });
  const original = Store.data;
  const item = { exId: 'bench', sets: [] };
  const draft = { id: 'draft', start: 10, items: [item] };
  const cases = [
    [{ sessions: [null] }, 'sessions[0]'],
    [{ sessions: [{ ...draft, start: 'bad' }] }, 'sessions[0].start'],
    [{ workouts: [{ id: 't', items: [{ sets: [] }] }] }, 'workouts[0].items[0].exId'],
    [{ active: { ...draft, items: [{ ...item, sets: {} }] } }, 'active.items[0].sets'],
    [{ measurements: [{ id: 'm', date: '2026-02-31' }] }, 'measurements[0].date'],
    [{ customExercises: [{ id: 'c', name: 'Raise', primary: [null] }] }, 'customExercises[0].primary'],
    [{ programs: [{ id: 'p', routineIds: 'wrong' }] }, 'programs[0].routineIds'],
    [{ photos: [false] }, 'photos[0]'],
    [{ favorites: [42] }, 'favorites'],
    [{ workouts: null }, 'workouts'],
  ];
  for (const set of [null, { type: 'X' }, { done: 'true' }, { reps: {} }, { pr: 'record' }]) {
    cases.push([{ active: { ...draft, items: [{ ...item, sets: [set] }] } }, 'active.items[0].sets[0]']);
  }
  for (const [invalid, path] of cases) {
    assert.throws(() => Store.replace(invalid), err => err.message.includes(path), path);
    assert.equal(Store.data, original);
  }
});

test('a malformed nested set on disk enters recovery and cannot be overwritten', async () => {
  const raw = good({ active: { id: 'a', start: 10, items: [{ exId: 'bench', sets: [null] }] } });
  const env = await storeEnv({ storage: { [KEY]: raw } });
  assert.equal(env.ctx.Store.loadError?.raw, raw);
  env.ctx.Store.save();
  assert.equal(env.localStorage.getItem(KEY), raw);
});

test('older sets, unknown exercise ids and partially typed values remain readable', async () => {
  const env = await storeEnv();
  const legacy = { id: 'a', start: 1, items: [{ exId: 'old', sets: [{ reps: '6-8' }, { weight: '7,', time: '0:' }] }] };
  env.ctx.Store.replace({ active: legacy });
  assert.equal(env.ctx.Store.data.active.items[0].sets[1].weight, '7,');
});

test('empty saved values trigger recovery on desktop and browser', async () => {
  const desktop = fakeDesktop({ text: '' });
  const { ctx: { Store } } = await storeEnv({ desktop });
  await Store.init();
  assert.equal(Store.loadError?.raw, '');
  Store.save();
  await Store.flushNow();
  assert.equal(desktop.saved.length, 0);
  const browser = await storeEnv({ storage: { [KEY]: '' } });
  assert.equal(browser.ctx.Store.loadError?.raw, '');
});

test('failed flush retains data for retry and drains edits made during retry', async () => {
  const desktop = fakeDesktop();
  const { ctx: { Store } } = await storeEnv({ desktop });
  const save = desktop.save;
  desktop.save = async () => { throw Error('full'); };
  Store.save();
  assert.equal(await Store.flushNow(), false);
  let finish;
  desktop.save = text => new Promise(resolve => { desktop.saved.push(text); finish = resolve; });
  const retry = Store.flushNow();
  Store.data.settings.unit = 'lb';
  Store.save();
  desktop.save = save;
  finish();
  assert.equal(await retry, true);
  assert.deepEqual(desktop.saved.map(s => JSON.parse(s).settings.unit), ['kg', 'lb']);
});

test('failed synchronous close warns and retains pending data', async () => {
  const desktop = fakeDesktop();
  desktop.saveSync = () => false;
  const env = await storeEnv({ desktop });
  env.ctx.Store.save();
  let stopped = false;
  env.fire('window', 'beforeunload', { preventDefault() { stopped = true; } });
  assert.ok(stopped);
  await env.ctx.Store.flushNow();
  assert.equal(desktop.saved.length, 1);
});
