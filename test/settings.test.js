// Settings flows (js/views/settings.js + js/dataio.js): safety copy before import / delete all / CSV import,
// Undo, restoring after unreadable data, and number-setting validation.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, settle } = require('./helpers');

const KEY = 'workout-tracker-v1';
const mine = JSON.stringify({ version: 1, workouts: [{ id: 'w', name: 'Mine', items: [] }], sessions: [{ id: 's', name: 'My session', start: 1, end: 2, items: [] }] });
const backup = { version: 1, workouts: [], sessions: [{ id: 'b', name: 'From backup', start: 5, end: 6, items: [] }] };

async function setup(opts = {}) {
  const env = await appEnv({ storage: { [KEY]: mine }, files: ['js/dataio.js', 'js/views/settings.js'], ...opts });
  // FileReader that "reads" a fake file {content}
  env.ctx.FileReader = class { readAsText(f) { this.result = f.content; Promise.resolve().then(() => this.onload()); } };
  return env;
}
const importFile = async (env, data) => {
  const el = { files: [{ content: typeof data === 'string' ? data : JSON.stringify(data) }], value: 'x' };
  env.ctx.App.changes.import(el);
  for (let i = 0; i < 5; i++) await settle();
};
const lastToast = env => env.toasts[env.toasts.length - 1];
const sessionNames = env => env.ctx.Store.data.sessions.map(s => s.name).join();

test('Delete all data keeps a safety copy, and Undo brings everything back', async () => {
  const env = await setup();
  await env.ctx.App.actions.reset();
  assert.equal(env.ctx.Store.data.sessions.length, 0);
  const snap = await env.ctx.Store.loadSnapshot();
  assert.equal(snap.reason, 'reset');
  assert.equal(snap.data.sessions[0].name, 'My session');

  const t = lastToast(env);
  assert.equal(t.msg, 'All data deleted');
  assert.equal(t.opts.action, 'Undo');
  await t.opts.onAction();
  assert.equal(sessionNames(env), 'My session');
  assert.equal(JSON.parse(env.localStorage.getItem(KEY)).workouts[0].name, 'Mine', 'restored data is saved');
});

test('Import backup keeps a safety copy of the replaced data, with Undo', async () => {
  const env = await setup();
  await importFile(env, backup);
  assert.equal(sessionNames(env), 'From backup');
  assert.equal((await env.ctx.Store.loadSnapshot()).data.sessions[0].name, 'My session');
  await lastToast(env).opts.onAction();
  assert.equal(sessionNames(env), 'My session');
});

test('if the safety copy fails, the user is asked, and backing out changes nothing', async () => {
  const env = await setup({ confirm: msg => !/Couldn't save a safety copy/.test(msg) });
  env.ctx.Store.snapshot = async () => { throw new Error('storage full'); };
  await env.ctx.App.actions.reset();
  assert.ok(env.asked.some(m => /Couldn't save a safety copy.*storage full/.test(m)));
  assert.equal(sessionNames(env), 'My session');
});

test('a backup from a newer app version is refused before anything is asked or changed', async () => {
  const env = await setup();
  await importFile(env, { ...backup, version: 7 });
  assert.match(lastToast(env).msg, /Could not read that file: .*newer version/);
  assert.equal(env.asked.length, 0);
  assert.equal(sessionNames(env), 'My session');
});

test('restoring a backup from the recovery screen keeps the unreadable data aside and offers no misleading Undo', async () => {
  const env = await setup({ storage: { [KEY]: '{"damaged' } });
  assert.ok(env.ctx.Store.loadError);
  await importFile(env, backup);
  assert.equal(env.ctx.Store.loadError, null);
  assert.equal(sessionNames(env), 'From backup');
  const aside = env.localStorage.keys().find(k => k.includes('.unreadable-'));
  assert.equal(env.localStorage.getItem(aside), '{"damaged');
  assert.equal(lastToast(env).msg, 'Backup imported');
  assert.equal(lastToast(env).opts.action, undefined);
  assert.equal(await env.ctx.Store.loadSnapshot(), null, 'no safety copy of the empty placeholder data');
});

test('CSV import keeps a safety copy taken before anything changed, with Undo', async () => {
  const env = await setup();
  const csv = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes\n' +
    '2026-03-01 18:00:00,Push,1h,Bench Press (Barbell),1,100,5,0,0,,\n';
  env.ctx.App.go = () => {};
  await env.ctx.DataIO.importFile({ text: async () => csv });
  assert.equal(sessionNames(env), 'My session,Push');
  const snap = await env.ctx.Store.loadSnapshot();
  assert.equal(snap.reason, 'csv-import');
  assert.equal(snap.data.sessions.length, 1);
  await lastToast(env).opts.onAction();
  assert.equal(sessionNames(env), 'My session');
});

test('number settings: invalid input is refused and the field goes back to the saved value', async () => {
  const env = await setup();
  const { App, Store } = env.ctx;
  const el = { dataset: { k: 'increment' }, value: 'abc' };
  App.changes['set-num'](el);
  assert.match(lastToast(env).msg, /Weight step must be a number/);
  assert.equal(el.value, '');
  assert.equal(Store.data.settings.increment, '');

  el.value = '1,25';
  App.changes['set-num'](el);
  assert.equal(Store.data.settings.increment, '1.25');
  assert.equal(el.value, '1.25');

  const min = { dataset: { k: 'volMin' }, value: '25' };
  App.changes['set-num'](min);
  assert.match(lastToast(env).msg, /below the maximum/);
  assert.equal(Store.data.settings.volMin, 10);
  assert.equal(min.value, 10);
});

test('a malformed backup is rejected before confirmation or a safety copy', async () => {
  const env = await setup();
  await importFile(env, { ...backup, workouts: [{ id: 'bad', items: [null] }] });
  assert.match(lastToast(env).msg, /workouts\[0\]\.items\[0\]/);
  assert.equal(env.asked.length, 0);
  assert.equal(await env.ctx.Store.loadSnapshot(), null);
  assert.equal(env.localStorage.getItem(KEY), mine);
});
