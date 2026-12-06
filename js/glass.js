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

  window.Glass = { track, release };
})();
