/* Liquid glass: the rim light of a .glass surface turns towards the pointer (or finger) on it.
   One listener for the whole page; at most one style update per frame, on the one surface under the pointer. */
(function () {
  let el = null, x = 0, y = 0, queued = false;

  function reset(g) {
    g.style.removeProperty('--gx');
    g.style.removeProperty('--gy');
  }
  function paint() {
    queued = false;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const pct = (v, a, len) => Math.round(Math.min(100, Math.max(0, ((v - a) / len) * 100))) + '%';
    el.style.setProperty('--gx', pct(x, r.left, r.width));
    el.style.setProperty('--gy', pct(y, r.top, r.height));
  }
  function track(e) {
    const g = e.target && e.target.closest ? e.target.closest('.glass') : null;
    if (g !== el) { if (el) reset(el); el = g; }
    if (!el) return;
    x = e.clientX; y = e.clientY;
    if (!queued) { queued = true; requestAnimationFrame(paint); }
  }
  // a finger lifts off: the light goes back to its resting place (top left)
  function release(e) {
    if (e.pointerType === 'mouse' || !el) return;
    reset(el);
    el = null;
  }

  document.addEventListener('pointermove', track, { passive: true });
  document.addEventListener('pointerdown', track, { passive: true });
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('blur', () => { if (el) { reset(el); el = null; } });

  /* ---------- lens: what's behind a .glass.lens surface bends near its edges ----------
     An SVG filter used as a backdrop-filter. Only Chromium (the Android WebView, Electron, Chrome) draws that;
     elsewhere the surface keeps its plain frosted glass. The CSS also switches it off for reduced transparency,
     more contrast and forced colours. */

  /** Can this browser draw an SVG filter behind an element? */
  function lensSupported() {
    return !!(window.CSS && CSS.supports && CSS.supports('backdrop-filter', 'url(#lens) blur(1px)'))
      && /Chrome\/\d+/.test((window.navigator && navigator.userAgent) || '');
  }

  /**
   * Displacement map (RGBA bytes) for a w×h rounded rectangle with corner radius r. Neutral (128) inside;
   * within `bezel` px of the edge, red/green point the sample inwards along the edge's normal, strongest at the
   * rim, so the content under the rim looks pulled in and magnified, like the thick edge of a lens.
   */
  function lensMap(w, h, r, bezel) {
    const px = new Uint8ClampedArray(w * h * 4);
    r = Math.min(r, w / 2, h / 2);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cx = x + 0.5 - w / 2, cy = y + 0.5 - h / 2;
        const qx = Math.abs(cx) - (w / 2 - r), qy = Math.abs(cy) - (h / 2 - r);
        let d, nx, ny; // distance past the edge (negative inside), outward normal
        if (qx > 0 && qy > 0) { const len = Math.hypot(qx, qy); d = len - r; nx = qx / len; ny = qy / len; }
        else if (qx > qy) { d = qx - r; nx = 1; ny = 0; }
        else { d = qy - r; nx = 0; ny = 1; }
        if (cx < 0) nx = -nx;
        if (cy < 0) ny = -ny;
        const depth = -d;
        const m = depth < 0 || depth >= bezel ? 0 : (1 - depth / bezel) ** 2;
        const i = (y * w + x) * 4;
        px[i] = Math.round(128 - nx * m * 127);
        px[i + 1] = Math.round(128 - ny * m * 127);
        px[i + 2] = 128;
        px[i + 3] = 255;
      }
    }
    return px;
  }

  const SVG = 'http://www.w3.org/2000/svg';
  let defs = null, lensCount = 0;
  /** Give `el` its own lens filter, redrawn whenever its size changes. */
  function lens(target) {
    if (!defs) {
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      defs = document.createElementNS(SVG, 'defs');
      svg.appendChild(defs);
      document.body.appendChild(svg);
    }
    const id = 'lens-' + ++lensCount;
    const filter = document.createElementNS(SVG, 'filter');
    filter.id = id;
    for (const [k, v] of [['x', '0'], ['y', '0'], ['width', '100%'], ['height', '100%'], ['color-interpolation-filters', 'sRGB']]) filter.setAttribute(k, v);
    const img = document.createElementNS(SVG, 'feImage');
    img.setAttribute('result', 'map');
    img.setAttribute('preserveAspectRatio', 'none');
    // sized in percent: pixel sizes get multiplied by the screen's pixel ratio in a backdrop filter (Chromium)
    for (const [k, v] of [['x', '0'], ['y', '0'], ['width', '100%'], ['height', '100%']]) img.setAttribute(k, v);
    const disp = document.createElementNS(SVG, 'feDisplacementMap');
    for (const [k, v] of [['in', 'SourceGraphic'], ['in2', 'map'], ['scale', '36'], ['xChannelSelector', 'R'], ['yChannelSelector', 'G']]) disp.setAttribute(k, v);
    filter.append(img, disp);
    defs.appendChild(filter);
    let size = '';
    const draw = () => {
      const w = Math.round(target.offsetWidth), h = Math.round(target.offsetHeight);
      if (!w || !h || size === w + 'x' + h) return;
      size = w + 'x' + h;
      const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').putImageData(new ImageData(lensMap(w, h, radius, Math.min(18, h * 0.35)), w, h), 0, 0);
      img.setAttribute('href', c.toDataURL());
    };
    draw();
    if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(draw)).observe(target);
    target.style.setProperty('--lens', `url(#${id})`);
  }

  if (lensSupported()) {
    document.documentElement.classList.add('lens-on');
    document.querySelectorAll('.glass.lens').forEach(lens);
  }

  /* ---------- speed test: how smoothly the page scrolls under the glass, with and without it ---------- */

  /** Frame times (ms between frames) → average, 95th percentile and the share of slow frames (over 25 ms). */
  function frameStats(deltas) {
    if (!deltas.length) return { frames: 0, avg: 0, p95: 0, slow: 0 };
    const sorted = [...deltas].sort((a, b) => a - b);
    const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
    const slow = deltas.filter(d => d > 25).length / deltas.length;
    return { frames: deltas.length, avg: Math.round(avg * 10) / 10, p95: Math.round(p95 * 10) / 10, slow: Math.round(slow * 100) / 100 };
  }

  /** Scroll the page up and down for `ms`, recording the time between frames. */
  function scrollRun(ms) {
    return new Promise(resolve => {
      const se = document.scrollingElement || document.documentElement;
      const start0 = se.scrollTop, span = Math.min(600, Math.max(0, se.scrollHeight - se.clientHeight));
      const deltas = [];
      let t0 = null, last = null;
      const step = t => {
        if (t0 === null) t0 = t; else deltas.push(t - last);
        last = t;
        se.scrollTop = Math.round(span * (0.5 - 0.5 * Math.cos(((t - t0) / 1000) * Math.PI * 2)));
        if (t - t0 < ms) requestAnimationFrame(step);
        else { se.scrollTop = start0; resolve(deltas); }
      };
      requestAnimationFrame(step);
    });
  }

  /** Measure scrolling with lens + blur (where supported), blur only, and no glass. */
  async function bench(ms = 2000) {
    const root = document.documentElement, lensWas = root.classList.contains('lens-on');
    const modes = (lensWas ? ['lens'] : []).concat(['blur', 'none']);
    const out = {};
    try {
      for (const m of modes) {
        root.classList.toggle('lens-on', m === 'lens');
        root.classList.toggle('bench-noblur', m === 'none');
        await scrollRun(250); // let the browser settle into the mode
        out[m] = frameStats(await scrollRun(ms));
      }
    } finally {
      root.classList.toggle('lens-on', lensWas);
      root.classList.remove('bench-noblur');
    }
    return out;
  }

  window.Glass = { track, release, lensSupported, lensMap, lens, frameStats, bench };
})();
