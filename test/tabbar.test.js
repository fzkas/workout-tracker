const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv } = require('./helpers');

async function setup(kind = 'tabbar') {
  const env = await storeEnv();
  const { ctx, document } = env;
  await env.load('js/ui.js', 'js/app.js');
  ctx.UI.icon = () => '';
  Object.assign(ctx.Views, { dashboard: { render: () => 'home' }, stats: { render: () => 'stats' } });
  const bar = document.getElementById(kind);
  bar.isConnected = true;
  bar.clientLeft = bar.clientTop = 0;
  bar.closest = () => bar;
  bar.classList.add(kind);
  bar.id = kind === 'tabbar' ? kind : '';
  const links = ['#/', '#/workouts', '#/stats'].map((hash, i) => ({
    ...document.createElement('a'), hash, offsetLeft: i * 100, offsetWidth: 100, offsetTop: 6, offsetHeight: 40,
  }));
  const pill = document.createElement('span');
  pill.getAnimations = () => [];
  bar.setPointerCapture = id => assert.equal(id, 1);
  bar.getBoundingClientRect = () => ({ left: 10, top: 0 });
  bar.querySelectorAll = () => links;
  bar.querySelector = s => s.includes('slide-ind') ? pill : links.find(a => a.classList.contains('on'));
  ctx.App.render();
  links[0].classList.add('on');
  document.startViewTransition = () => assert.fail('tab selection should paint immediately');
  const fire = (type, clientX, pointerId = 1, clientY = 26) => env.fire('document', type, {
    target: bar, clientY,
    type, clientX, pointerId, isPrimary: true, button: 0, preventDefault() {},
  });
  return { ctx, pill, fire, links, bar, navigate: () => env.fire('window', 'hashchange') };
}

test('press previews immediately and release switches without waiting for a view transition', async () => {
  const { ctx, pill, fire, navigate } = await setup();
  fire('pointerdown', 260);
  assert.equal(pill.style.transform, 'translate(200px, 6px)');
  assert.equal(ctx.location.hash, '');
  fire('pointerup', 260);
  assert.equal(ctx.location.hash, '#/stats');
  navigate();
  assert.equal(ctx.App.route.name, 'stats');
});

test('the pill tracks the pointer, clamps at the edge and commits only the release tab', async () => {
  const { ctx, pill, fire } = await setup();
  fire('pointerdown', 60);
  fire('pointermove', 190);
  assert.equal(pill.style.transform, 'translate(130px, 6px)');
  fire('pointermove', 420);
  assert.equal(pill.style.transform, 'translate(200px, 6px)');
  assert.equal(ctx.location.hash, '');
  fire('pointerup', 155);
  assert.equal(ctx.location.hash, '#/workouts');
});

test('a second pointer is ignored and cancellation restores the current tab', async () => {
  const { ctx, pill, fire } = await setup();
  fire('pointerdown', 160);
  fire('pointerup', 260, 2);
  fire('pointercancel', 160);
  assert.equal(ctx.location.hash, '');
  assert.equal(pill.style.transform, 'translate(0px, 6px)');
});

test('subnav drags select the link under the release point, even with unequal widths', async () => {
  const { fire, links, ctx } = await setup('subnav');
  links[0].offsetWidth = 160;
  links[1].offsetLeft = 160;
  links[1].offsetWidth = 40;
  fire('pointerdown', 60);
  fire('pointermove', 200);
  fire('pointerup', 155);
  assert.equal(ctx.location.hash, '#/');
});

test('segmented controls click only on release and restore selection if the change is declined', async () => {
  const { fire, links, pill } = await setup('seg');
  const clicks = [];
  links.forEach((link, i) => { delete link.hash; link.click = () => clicks.push(i); });
  fire('pointerdown', 60);
  fire('pointermove', 160);
  assert.deepEqual(clicks, []);
  fire('pointerup', 260);
  assert.deepEqual(clicks, [2]);
  assert.ok(links[0].classList.contains('on'));
  assert.equal(pill.style.transform, 'translate(0px, 6px)');
  fire('pointerdown', 160);
  fire('pointercancel', 160);
  assert.deepEqual(clicks, [2]);
});

test('sidebar follows vertical movement and selects the release row', async () => {
  const { fire, links, pill, ctx } = await setup('sidebar');
  links.forEach((link, i) => { link.offsetLeft = 0; link.offsetTop += 40 * i; });
  fire('pointerdown', 60);
  fire('pointermove', 60, 1, 76);
  assert.equal(pill.style.transform, 'translate(0px, 56px)');
  fire('pointerup', 60, 1, 106);
  assert.equal(ctx.location.hash, '#/stats');
});

test('wrapped period picker refreshes from the released option without replaying the slide', async () => {
  const { fire, links, bar } = await setup('seg');
  const last = links[2];
  delete last.hash;
  last.offsetTop = 46;
  last.offsetLeft = 0;
  let selected;
  last.click = () => {
    selected = links.findIndex(link => link.classList.contains('on'));
    bar.isConnected = false;
  };
  fire('pointerdown', 160);
  fire('pointermove', 60, 1, 66);
  fire('pointerup', 60, 1, 66);
  assert.equal(selected, 2);
});
