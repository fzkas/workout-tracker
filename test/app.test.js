// App shell (js/app.js): a page that crashes shows an error card; unreadable data shows the recovery screen.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, settle } = require('./helpers');

function setup({ storage, confirm = true } = {}) {
  const env = appEnv({
    storage, confirm,
    views: {
      broken: { title: 'Broken', render: () => { throw new Error('boom <b>'); } },
      badmount: { title: 'Bad mount', render: () => '<p>x</p>', mount: () => { throw new Error('mount failed'); } },
    },
  });
  return { env, ctx: env.ctx, view: env.view, get toastMsgs() { return env.toasts.map(t => t.msg); } };
}

test('a page that throws while rendering shows an error card, and the nav still renders', () => {
  const { ctx, view, env } = setup();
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

test('a page whose mount() throws shows the error card too', () => {
  const { ctx, view } = setup();
  ctx.location.hash = '#/badmount';
  ctx.App.render();
  assert.match(view.innerHTML, /Something went wrong/);
  assert.match(view.innerHTML, /mount failed/);
});

test('errors outside rendering become one toast, not a flood', () => {
  const t = setup();
  t.env.fire('window', 'error', { error: new Error('handler broke') });
  t.env.fire('window', 'unhandledrejection', { reason: new Error('promise broke') });
  assert.deepEqual(t.toastMsgs, ['Something went wrong: handler broke']);
});

test('unreadable saved data shows the recovery screen on every page', () => {
  const { ctx, view } = setup({ storage: { 'workout-tracker-v1': '{"broken' } });
  for (const hash of ['#/', '#/settings', '#/broken']) {
    ctx.location.hash = hash;
    ctx.App.render();
    assert.match(view.innerHTML, /Your saved data couldn't be opened/, hash);
    assert.match(view.innerHTML, /data-act="recovery-copy"/);
    assert.match(view.innerHTML, /data-ch="import"/);
  }
});

test('Start fresh on the recovery screen keeps the unreadable data, then the app works normally', async () => {
  const { ctx, env, view } = setup({ storage: { 'workout-tracker-v1': '{"broken' } });
  await ctx.App.actions['recovery-fresh']();
  assert.equal(ctx.Store.loadError, null);
  const aside = env.localStorage.keys().find(k => k.includes('.unreadable-'));
  assert.equal(env.localStorage.getItem(aside), '{"broken');
  assert.equal(JSON.parse(env.localStorage.getItem('workout-tracker-v1')).sessions.length, 0);
  ctx.App.render();
  assert.match(view.innerHTML, /dashboard ok/);
});

test('backing out of Start fresh changes nothing', async () => {
  const { ctx, env } = setup({ storage: { 'workout-tracker-v1': '{"broken' }, confirm: false });
  await ctx.App.actions['recovery-fresh']();
  await settle();
  assert.ok(ctx.Store.loadError);
  assert.equal(env.localStorage.getItem('workout-tracker-v1'), '{"broken');
});
