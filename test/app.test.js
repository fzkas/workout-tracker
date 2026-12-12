// App shell (js/app.js): a page that crashes shows an error card; unreadable data shows the recovery screen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, settle } = require('./helpers');

async function setup({ storage, confirm = true } = {}) {
  const env = await appEnv({
    storage, confirm,
    views: {
      broken: { title: 'Broken', render: () => { throw new Error('boom <b>'); } },
      badmount: { title: 'Bad mount', render: () => '<p>x</p>', mount: () => { throw new Error('mount failed'); } },
    },
  });
  return { env, ctx: env.ctx, view: env.view, get toastMsgs() { return env.toasts.map(t => t.msg); } };
}

test('a page that throws while rendering shows an error card, and the nav still renders', async () => {
  const { ctx, view, env } = await setup();
  ctx.location.hash = '#/broken';
  ctx.App.render();
  assert.match(view.innerHTML, /Something went wrong on this page/);
  assert.match(view.innerHTML, /boom &lt;b&gt;/, 'error details are escaped');
  assert.match(view.innerHTML, /href="#\/"/, 'a way back');
  assert.match(env.document.getElementById('tabbar').innerHTML, /Dashboard/);
  assert.match(env.document.title, /^Error/);

  ctx.location.hash = '#/';
  ctx.App.render();
  assert.match(view.innerHTML, /dashboard ok/, 'other pages keep working');
});

test('a page whose mount() throws shows the error card too', async () => {
  const { ctx, view } = await setup();
  ctx.location.hash = '#/badmount';
  ctx.App.render();
  assert.match(view.innerHTML, /Something went wrong/);
  assert.match(view.innerHTML, /mount failed/);
});

test('errors outside rendering become one toast, not a flood', async () => {
  const t = await setup();
  t.env.fire('window', 'error', { error: new Error('handler broke') });
  t.env.fire('window', 'unhandledrejection', { reason: new Error('promise broke') });
  assert.deepEqual(t.toastMsgs, ['Something went wrong: handler broke']);
});

test('unreadable saved data shows the recovery screen on every page', async () => {
  const { ctx, view } = await setup({ storage: { 'workout-tracker-v1': '{"broken' } });
  for (const hash of ['#/', '#/settings', '#/broken']) {
    ctx.location.hash = hash;
    ctx.App.render();
    assert.match(view.innerHTML, /Your saved data couldn't be opened/, hash);
    assert.match(view.innerHTML, /data-act="recovery-copy"/);
    assert.match(view.innerHTML, /data-ch="import"/);
  }
});

test('Start fresh on the recovery screen keeps the unreadable data, then the app works normally', async () => {
  const { ctx, env, view } = await setup({ storage: { 'workout-tracker-v1': '{"broken' } });
  await ctx.App.actions['recovery-fresh']();
  assert.equal(ctx.Store.loadError, null);
  const aside = env.localStorage.keys().find(k => k.includes('.unreadable-'));
  assert.equal(env.localStorage.getItem(aside), '{"broken');
  assert.equal(JSON.parse(env.localStorage.getItem('workout-tracker-v1')).sessions.length, 0);
  ctx.App.render();
  assert.match(view.innerHTML, /dashboard ok/);
});

test('backing out of Start fresh changes nothing', async () => {
  const { ctx, env } = await setup({ storage: { 'workout-tracker-v1': '{"broken' }, confirm: false });
  await ctx.App.actions['recovery-fresh']();
  await settle();
  assert.ok(ctx.Store.loadError);
  assert.equal(env.localStorage.getItem('workout-tracker-v1'), '{"broken');
});

/* ---------- recovery from a last-good copy (phone: js/mobile.js loadBackups) ---------- */
const GOOD = '{"version":1,"workouts":[],"sessions":[{"id":"a","name":"Kept","start":1,"end":2,"items":[]}]}';
async function phone({ confirm = true, keepAsideFails = false } = {}) {
  const disk = { 'workouts.json': '{"cut' };
  const desktop = {
    platform: 'android',
    load: async () => disk['workouts.json'],
    save: async t => { disk['workouts.json'] = t; },
    saveSync() {},
    keepAside: async t => { if (keepAsideFails) throw new Error('disk full'); disk.aside = t; },
    saveSnapshot: async () => {}, loadSnapshot: async () => null,
    saveBackup: async () => {},
    loadBackups: async () => [{ kind: 'memory', text: GOOD }],
  };
  const env = await appEnv({ desktop, confirm });
  return { env, ctx: env.ctx, view: env.view, disk };
}

test('recovery screen offers the last-good copy, with how many workouts it holds', async () => {
  const { ctx, view } = await phone();
  await ctx.Store.init();
  ctx.App.render();
  assert.match(view.innerHTML, /data-act="recovery-use" data-i="0"/);
  assert.match(view.innerHTML, /1 workout/);
});

test('using the last-good copy keeps the unreadable data aside, loads the copy and saves it', async () => {
  const { ctx, disk } = await phone();
  await ctx.Store.init();
  await ctx.App.actions['recovery-use']({ dataset: { i: '0' } });
  assert.equal(ctx.Store.loadError, null);
  assert.equal(disk.aside, '{"cut');
  assert.equal(ctx.Store.data.sessions[0].name, 'Kept');
  await ctx.Store.flushNow();
  assert.equal(JSON.parse(disk['workouts.json']).sessions[0].name, 'Kept');
});

test('backing out of using the last-good copy changes nothing', async () => {
  const { ctx, disk } = await phone({ confirm: false });
  await ctx.Store.init();
  await ctx.App.actions['recovery-use']({ dataset: { i: '0' } });
  assert.ok(ctx.Store.loadError);
  assert.equal(disk['workouts.json'], '{"cut');
  assert.equal(disk.aside, undefined);
});

test('if the unreadable data cannot be kept aside, it asks again; saying no changes nothing', async () => {
  let n = 0;
  const { ctx, disk } = await phone({ keepAsideFails: true, confirm: () => ++n === 1 });
  await ctx.Store.init();
  await ctx.App.actions['recovery-use']({ dataset: { i: '0' } });
  assert.equal(n, 2);
  assert.ok(ctx.Store.loadError);
  assert.equal(disk['workouts.json'], '{"cut');
});
