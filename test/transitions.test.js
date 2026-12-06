// Page switches: animated with a view transition where the browser has one, plain everywhere else.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, settle } = require('./helpers');

const views = {
  workouts: { title: 'Workouts', render: () => '<p>workouts page</p>' },
  stats: { title: 'Statistics', render: () => '<p>stats page</p>' },
};

/** A fake document.startViewTransition: records the update callbacks and runs them when told to. */
function withTransitions(env, { skipped = false } = {}) {
  const pending = [];
  env.document.startViewTransition = cb => {
    pending.push(cb);
    // a skipped transition (hidden tab, newer transition) rejects `ready`
    return { ready: skipped ? Promise.reject(new Error('skipped')) : Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve() };
  };
  return { pending, run: () => { while (pending.length) pending.shift()(); } };
}

test('without view transitions a page switch draws at once', () => {
  const env = appEnv({ views });
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  assert.match(env.view.innerHTML, /stats page/);
});

test('a page switch draws inside a view transition, in the direction of the menu item', () => {
  const env = appEnv({ views });
  const vt = withTransitions(env);
  env.ctx.App.render(); // first load: nothing to animate from
  assert.equal(vt.pending.length, 0);
  assert.match(env.view.innerHTML, /dashboard ok/);

  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  assert.equal(vt.pending.length, 1);
  assert.match(env.view.innerHTML, /dashboard ok/, 'the update waits for the transition');
  assert.equal(env.document.documentElement.dataset.navDir, 'fwd');
  vt.run();
  assert.match(env.view.innerHTML, /stats page/);

  env.ctx.location.hash = '#/workouts';
  env.ctx.App.render();
  assert.equal(env.document.documentElement.dataset.navDir, 'back');
  vt.run();
  assert.match(env.view.innerHTML, /workouts page/);
});

test('refreshing the same page does not start a transition', () => {
  const env = appEnv({ views });
  const vt = withTransitions(env);
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  env.ctx.App.refresh();
  assert.equal(vt.pending.length, 0);
  assert.match(env.view.innerHTML, /stats page/);
});

test('renders asked for during a transition draw the latest page once', () => {
  const env = appEnv({ views });
  const vt = withTransitions(env);
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  env.ctx.location.hash = '#/workouts';
  env.ctx.App.render();
  env.ctx.App.refresh();
  assert.equal(vt.pending.length, 1);
  vt.run();
  assert.match(env.view.innerHTML, /workouts page/);
  // and the next switch can animate again
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  assert.equal(vt.pending.length, 1);
});

test('with reduced motion a page switch draws at once', () => {
  const env = appEnv({ views });
  const vt = withTransitions(env);
  env.ctx.matchMedia = q => ({ matches: q.includes('reduced-motion') });
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  assert.equal(vt.pending.length, 0);
  assert.match(env.view.innerHTML, /stats page/);
});

test('a skipped transition is not reported as an error', async () => {
  const env = appEnv({ views });
  const vt = withTransitions(env, { skipped: true });
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  vt.run();
  await settle();
  assert.equal(env.toasts.length, 0);
  assert.match(env.view.innerHTML, /stats page/);
});
