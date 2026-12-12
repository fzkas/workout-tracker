const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv } = require('./helpers');

function setup() {
  const env = storeEnv();
  const { ctx, document } = env;
  ctx.UI.icon = () => '';
  ctx.Views = { dashboard: { render: () => 'home' }, stats: { render: () => 'stats' } };
  const bar = document.getElementById('tabbar');
  const handlers = {};
  const links = ['#/', '#/workouts', '#/stats'].map((hash, i) => ({
    ...document.createElement('a'), hash, offsetLeft: i * 100, offsetWidth: 100, offsetTop: 6,
  }));
  const pill = document.createElement('span');
  bar.addEventListener = (name, fn) => { handlers[name] = fn; };
  bar.setPointerCapture = id => assert.equal(id, 1);
  bar.getBoundingClientRect = () => ({ left: 10 });
  bar.querySelectorAll = () => links;
  bar.querySelector = s => s.includes('slide-ind') ? pill : links.find(a => a.classList.contains('on'));
  env.load('js/app.js');
  ctx.App.render();
  document.startViewTransition = () => assert.fail('tab selection should paint immediately');
  const fire = (type, clientX, pointerId = 1) => handlers[type]({
    type, clientX, pointerId, isPrimary: true, button: 0, preventDefault() {},
  });
  return { ctx, pill, fire, navigate: () => env.fire('window', 'hashchange') };
}

test('press previews immediately and release switches without waiting for a view transition', () => {
  const { ctx, pill, fire, navigate } = setup();
  fire('pointerdown', 260);
  assert.equal(pill.style.transform, 'translate(200px, 6px)');
  assert.equal(ctx.location.hash, '');
  fire('pointerup', 260);
  assert.equal(ctx.location.hash, '#/stats');
  navigate();
  assert.equal(ctx.App.route.name, 'stats');
});

test('the pill tracks the pointer, clamps at the edge and commits only the release tab', () => {
  const { ctx, pill, fire } = setup();
  fire('pointerdown', 60);
  fire('pointermove', 190);
  assert.equal(pill.style.transform, 'translate(130px, 6px)');
  fire('pointermove', 420);
  assert.equal(pill.style.transform, 'translate(200px, 6px)');
  assert.equal(ctx.location.hash, '');
  fire('pointerup', 155);
  assert.equal(ctx.location.hash, '#/workouts');
});

test('a second pointer is ignored and cancellation restores the current tab', () => {
  const { ctx, pill, fire } = setup();
  fire('pointerdown', 160);
  fire('pointerup', 260, 2);
  fire('pointercancel', 160);
  assert.equal(ctx.location.hash, '');
  assert.equal(pill.style.transform, 'translate(0px, 6px)');
});
