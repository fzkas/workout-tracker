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

test('without view transitions a page switch draws at once', async () => {
  const env = await appEnv({ views });
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  assert.match(env.view.innerHTML, /stats page/);
});

test('a page switch draws inside a view transition, in the direction of the menu item', async () => {
  const env = await appEnv({ views });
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

test('refreshing the same page does not start a transition', async () => {
  const env = await appEnv({ views });
  const vt = withTransitions(env);
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  env.ctx.App.refresh();
  assert.equal(vt.pending.length, 0);
  assert.match(env.view.innerHTML, /stats page/);
});

test('renders asked for during a transition draw the latest page once', async () => {
  const env = await appEnv({ views });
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

test('with reduced motion a page switch draws at once', async () => {
  const env = await appEnv({ views });
  const vt = withTransitions(env);
  env.ctx.matchMedia = q => ({ matches: q.includes('reduced-motion') });
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  assert.equal(vt.pending.length, 0);
  assert.match(env.view.innerHTML, /stats page/);
});

test('a skipped transition is not reported as an error', async () => {
  const env = await appEnv({ views });
  const vt = withTransitions(env, { skipped: true });
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  vt.run();
  await settle();
  assert.equal(env.toasts.length, 0);
  assert.match(env.view.innerHTML, /stats page/);
});

test('selected pills: every bar is switched over before any is measured (no flicker)', async () => {
  // Measuring (offsetLeft…) makes the browser compute styles. If a bar still shows its own highlight
  // then, switching it off afterwards makes that highlight fade out: every switch on the page flickers.
  const marked = new Set(), all = [];
  let readsTooEarly = 0;
  const check = () => { if (all.some(c => !marked.has(c))) readsTooEarly++; };
  const bar = () => {
    const kids = [];
    const on = { className: 'on' };
    for (const k of ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight']) Object.defineProperty(on, k, { get: () => (check(), 10) });
    const c = {
      id: '', classList: { add: n => n === 'slides' && marked.add(c), contains: n => n === 'seg' },
      querySelector: s => (s === ':scope > .on' ? on : kids.find(k => k.className === 'slide-ind') || null),
      prepend: el => kids.unshift(el),
      get offsetWidth() { check(); return 100; },
    };
    all.push(c);
    return c;
  };
  let bars = [];
  const env = await appEnv({ views: { ...views, settings: { title: 'Settings', render: () => { bars = [bar(), bar(), bar()]; return '<p>settings</p>'; } } } });
  env.document.querySelectorAll = () => bars;
  env.ctx.location.hash = '#/settings';
  env.ctx.App.render();
  assert.equal(bars.length, 3);
  assert.ok(bars.every(c => marked.has(c)), 'every bar gets its pill');
  assert.equal(readsTooEarly, 0);
});

test('transition names are only set during a page switch (they would stop the session bar blurring the wallpaper)', async () => {
  const env = await appEnv({ views });
  let finish;
  env.document.startViewTransition = cb => {
    env.ctx.__cb = cb;
    return { ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), finished: new Promise(r => { finish = r; }) };
  };
  const cls = env.document.documentElement.classList;
  env.ctx.App.render();
  assert.equal(cls.contains('page-switch'), false);
  env.ctx.location.hash = '#/stats';
  env.ctx.App.render();
  assert.equal(cls.contains('page-switch'), true, 'set before the old page is captured');
  env.ctx.__cb();
  assert.equal(cls.contains('page-switch'), true, 'kept while the new page is captured');
  finish();
  await settle();
  assert.equal(cls.contains('page-switch'), false);
});

test('an older switch ending does not clear the names a newer switch still uses', async () => {
  const env = await appEnv({ views });
  const finishers = [];
  env.document.startViewTransition = cb => {
    env.ctx.__cb = cb;
    return { ready: Promise.resolve(), updateCallbackDone: Promise.resolve(), finished: new Promise(r => finishers.push(r)) };
  };
  const cls = env.document.documentElement.classList;
  env.ctx.App.render();
  env.ctx.location.hash = '#/stats'; env.ctx.App.render(); env.ctx.__cb();
  env.ctx.location.hash = '#/workouts'; env.ctx.App.render(); env.ctx.__cb();
  finishers[0](); // the first one ends (skipped by the second)
  await settle();
  assert.equal(cls.contains('page-switch'), true);
  finishers[1]();
  await settle();
  assert.equal(cls.contains('page-switch'), false);
});
