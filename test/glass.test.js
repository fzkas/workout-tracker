// js/glass.js: the rim light follows the pointer on the .glass surface under it.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv } = require('./helpers');

/** A fake .glass element at (left, top) of size w×h, recording its custom properties. */
function surface(left, top, w, h) {
  const props = {};
  const el = {
    props,
    style: { setProperty: (k, v) => { props[k] = v; }, removeProperty: k => { delete props[k]; } },
    getBoundingClientRect: () => ({ left, top, width: w, height: h }),
  };
  el.closest = sel => (sel === '.glass' ? el : null);
  return el;
}
const plainEl = { closest: () => null };

function setup() {
  const frames = [];
  const env = makeEnv({ globals: { requestAnimationFrame: fn => frames.push(fn) } });
  env.load('js/glass.js');
  const flush = () => { while (frames.length) frames.shift()(); };
  const move = (target, x, y, type = 'pointermove', pointerType = 'mouse') => env.fire('document', type, { target, clientX: x, clientY: y, pointerType });
  return { env, frames, flush, move };
}

test('the rim turns towards the pointer, as a percentage of the surface', () => {
  const { flush, move } = setup();
  const bar = surface(100, 50, 200, 40);
  move(bar, 150, 60);
  flush();
  assert.deepEqual({ ...bar.props }, { '--gx': '25%', '--gy': '25%' });
  move(bar, 400, 0); // pointer captured outside the box: clamped to the edge
  flush();
  assert.deepEqual({ ...bar.props }, { '--gx': '100%', '--gy': '0%' });
});

test('at most one update per frame, with the latest position', () => {
  const { frames, flush, move } = setup();
  const bar = surface(0, 0, 100, 100);
  move(bar, 10, 10);
  move(bar, 20, 20);
  move(bar, 30, 30);
  assert.equal(frames.length, 1);
  flush();
  assert.equal(bar.props['--gx'], '30%');
});

test('leaving a surface puts its light back', () => {
  const { flush, move } = setup();
  const a = surface(0, 0, 100, 100), b = surface(0, 200, 100, 100);
  move(a, 50, 50); flush();
  move(b, 50, 250); flush();
  assert.deepEqual({ ...a.props }, {});
  assert.equal(b.props['--gy'], '50%');
  move(plainEl, 500, 500); flush();
  assert.deepEqual({ ...b.props }, {});
});

test('a lifted finger puts the light back; a mouse button release does not', () => {
  const { flush, move } = setup();
  const bar = surface(0, 0, 100, 100);
  move(bar, 80, 20, 'pointerdown', 'mouse'); flush();
  move(bar, 80, 20, 'pointerup', 'mouse');
  assert.equal(bar.props['--gx'], '80%');
  move(bar, 40, 20, 'pointerdown', 'touch'); flush();
  assert.equal(bar.props['--gx'], '40%');
  move(bar, 40, 20, 'pointerup', 'touch');
  assert.deepEqual({ ...bar.props }, {});
});
