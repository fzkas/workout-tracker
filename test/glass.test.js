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

async function setup() {
  const frames = [];
  const env = makeEnv({ globals: { requestAnimationFrame: fn => frames.push(fn) } });
  await env.load('js/glass.js');
  const flush = () => { while (frames.length) frames.shift()(); };
  const move = (target, x, y, type = 'pointermove', pointerType = 'mouse') => env.fire('document', type, { target, clientX: x, clientY: y, pointerType });
  return { env, frames, flush, move };
}

test('the rim turns towards the pointer, as a percentage of the surface', async () => {
  const { flush, move } = await setup();
  const bar = surface(100, 50, 200, 40);
  move(bar, 150, 60);
  flush();
  assert.deepEqual({ ...bar.props }, { '--gx': '25%', '--gy': '25%' });
  move(bar, 400, 0); // pointer captured outside the box: clamped to the edge
  flush();
  assert.deepEqual({ ...bar.props }, { '--gx': '100%', '--gy': '0%' });
});

test('at most one update per frame, with the latest position', async () => {
  const { frames, flush, move } = await setup();
  const bar = surface(0, 0, 100, 100);
  move(bar, 10, 10);
  move(bar, 20, 20);
  move(bar, 30, 30);
  assert.equal(frames.length, 1);
  flush();
  assert.equal(bar.props['--gx'], '30%');
});

test('leaving a surface puts its light back', async () => {
  const { flush, move } = await setup();
  const a = surface(0, 0, 100, 100), b = surface(0, 200, 100, 100);
  move(a, 50, 50); flush();
  move(b, 50, 250); flush();
  assert.deepEqual({ ...a.props }, {});
  assert.equal(b.props['--gy'], '50%');
  move(plainEl, 500, 500); flush();
  assert.deepEqual({ ...b.props }, {});
});

test('a lifted finger puts the light back; a mouse button release does not', async () => {
  const { flush, move } = await setup();
  const bar = surface(0, 0, 100, 100);
  move(bar, 80, 20, 'pointerdown', 'mouse'); flush();
  move(bar, 80, 20, 'pointerup', 'mouse');
  assert.equal(bar.props['--gx'], '80%');
  move(bar, 40, 20, 'pointerdown', 'touch'); flush();
  assert.equal(bar.props['--gx'], '40%');
  move(bar, 40, 20, 'pointerup', 'touch');
  assert.deepEqual({ ...bar.props }, {});
});

/* ---------- lens ---------- */

const CHROME = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';

function lensEnv({ supports = true, ua = CHROME, surfaces = [] } = {}) {
  const env = makeEnv({
    globals: {
      requestAnimationFrame() {},
      CSS: { escape: s => s, supports: (p, v) => supports && p === 'backdrop-filter' && /url\(/.test(v) },
      navigator: { userAgent: ua },
    },
  });
  env.document.querySelectorAll = sel => (sel === '.glass.lens' ? surfaces : []);
  return env;
}

/** Bytes of pixel (x, y) in a map from lensMap. */
const at = (px, w, x, y) => [...px.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];

test('lens map: neutral in the middle, pointing inwards at the edges, the same on both sides', async () => {
  const env = lensEnv({ supports: false });
  await env.load('js/glass.js');
  const { lensMap } = env.ctx.Glass;
  const w = 100, h = 40, px = lensMap(w, h, 20, 12);
  assert.equal(px.length, w * h * 4);
  assert.deepEqual(at(px, w, 50, 20), [128, 128, 128, 255], 'no bending in the middle');
  const left = at(px, w, 30, 0), right = at(px, w, 69, 0);
  assert.ok(at(px, w, 50, 0)[1] > 200, 'top edge samples from below (inwards)');
  assert.ok(at(px, w, 50, 39)[1] < 56, 'bottom edge samples from above');
  assert.ok(at(px, w, 10, 20)[0] > 128, 'left end samples from the right');
  assert.ok(at(px, w, 89, 20)[0] < 128, 'right end samples from the left');
  assert.equal(left[1], right[1], 'mirror images left and right');
  assert.equal(left[0] - 128, 128 - right[0]);
  // strongest at the rim, fading towards the middle
  assert.ok(at(px, w, 50, 1)[1] > at(px, w, 50, 6)[1] && at(px, w, 50, 6)[1] > at(px, w, 50, 11)[1]);
  assert.equal(at(px, w, 50, 12)[1], 128, 'nothing past the bezel');
});

test('the lens is only switched on where the browser can draw an SVG backdrop filter (Chromium)', async () => {
  for (const [opts, want] of [[{}, true], [{ supports: false }, false], [{ ua: FIREFOX }, false]]) {
    const env = lensEnv(opts);
    await env.load('js/glass.js');
    assert.equal(env.document.documentElement.classList.contains('lens-on'), want, JSON.stringify(opts));
  }
  // and the script still loads where there is no CSS.supports, ResizeObserver or canvas at all
  const bare = makeEnv({ globals: { CSS: undefined, navigator: undefined } });
  await bare.load('js/glass.js');
  assert.equal(bare.ctx.Glass.lensSupported(), false);
});

test('the displacement map covers the surface in percent (pixel sizes get doubled on 2× screens)', async () => {
  const made = [];
  const node = tag => {
    const attrs = {}, kids = [];
    const n = { tag, attrs, kids, style: {}, setAttribute: (k, v) => { attrs[k] = String(v); }, appendChild: c => kids.push(c), append: (...c) => kids.push(...c) };
    made.push(n);
    return n;
  };
  const bar = { offsetWidth: 347, offsetHeight: 64, style: { props: {}, setProperty(k, v) { this.props[k] = v; } } };
  const env = lensEnv({ surfaces: [bar] });
  env.document.createElementNS = (ns, tag) => node(tag);
  env.document.createElement = () => ({ getContext: () => ({ putImageData() {} }), toDataURL: () => 'data:image/png;base64,MAP' });
  env.ctx.ImageData = function ImageData(data, w, h) { Object.assign(this, { data, w, h }); };
  env.ctx.getComputedStyle = () => ({ borderTopLeftRadius: '32px' });
  await env.load('js/glass.js');
  const img = made.find(n => n.tag === 'feImage');
  assert.deepEqual({ x: img.attrs.x, y: img.attrs.y, w: img.attrs.width, h: img.attrs.height }, { x: '0', y: '0', w: '100%', h: '100%' });
  assert.equal(img.attrs.href, 'data:image/png;base64,MAP');
  const filter = made.find(n => n.tag === 'filter');
  assert.equal(bar.style.props['--lens'], `url(#${filter.id})`);
});

/* ---------- speed test ---------- */

test('frame stats: average, slowest 5% and the share of slow frames', async () => {
  const env = lensEnv({ supports: false });
  await env.load('js/glass.js');
  const { frameStats } = env.ctx.Glass;
  const deltas = [...Array(18).fill(16), 40, 50]; // 20 frames, 2 slow
  const s = frameStats(deltas);
  assert.equal(s.frames, 20);
  assert.equal(s.avg, 18.9);
  assert.equal(s.p95, 40);
  assert.equal(s.slow, 0.1);
  assert.deepEqual({ ...frameStats([]) }, { frames: 0, avg: 0, p95: 0, slow: 0 });
});

test('the speed test runs each mode and puts the glass back as it was', async () => {
  let now = 0;
  const env = lensEnv();
  env.ctx.requestAnimationFrame = fn => setImmediate(() => fn((now += 16)));
  const se = { scrollTop: 120, scrollHeight: 2000, clientHeight: 800 };
  env.document.scrollingElement = se;
  await env.load('js/glass.js');
  const cls = env.document.documentElement.classList;
  const seen = [];
  const orig = env.ctx.requestAnimationFrame;
  env.ctx.requestAnimationFrame = fn => { seen.push(`${cls.contains('lens-on')}/${cls.contains('bench-noblur')}`); orig(fn); };
  const r = await env.ctx.Glass.bench(100);
  assert.deepEqual(Object.keys(r), ['lens', 'blur', 'none']);
  assert.ok(r.blur.frames > 3 && r.blur.avg === 16);
  assert.deepEqual([...new Set(seen)], ['true/false', 'false/false', 'false/true']);
  assert.equal(cls.contains('lens-on'), true);
  assert.equal(cls.contains('bench-noblur'), false);
  assert.equal(se.scrollTop, 120, 'scroll position put back');
});
