/* App shell: router, navigation, global event delegation. */
(function () {
  const icon = UI.icon;

  const NAV = [
    { route: '', label: 'Dashboard', icon: 'home', tab: true },
    { route: 'workouts', label: 'Workouts', icon: 'dumbbell', tab: true },
    { route: 'programs', label: 'Programs', icon: 'calendar' },
    { route: 'history', label: 'History', icon: 'history' },
    { route: 'stats', label: 'Statistics', icon: 'chart', tab: true },
    { route: 'report', label: 'Monthly report', icon: 'report' },
    { route: 'measurements', label: 'Measurements', icon: 'ruler' },
    { route: 'exercises', label: 'Exercises', icon: 'list' },
    { route: 'settings', label: 'Settings', icon: 'gear' },
  ];

  // Phone: three tabs; every other page lives under one of them, reached through a sub-menu at the top.
  const GROUPS = {
    workouts: [['workouts', 'Routines'], ['programs', 'Programs'], ['history', 'History'], ['exercises', 'Exercises']],
    stats: [['stats', 'Overview'], ['report', 'Monthly'], ['measurements', 'Body']],
  };
  const TAB_OF = { '': '', settings: '', workouts: 'workouts', programs: 'workouts', history: 'workouts', exercises: 'workouts', session: 'workouts', summary: 'workouts', stats: 'stats', report: 'stats', measurements: 'stats' };
  const groupOf = name => Object.keys(GROUPS).find(g => GROUPS[g].some(([r]) => r === name));
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** Order of a route in the menu, so a page switch can slide the right way (sub-pages count as their tab). */
  function navIndex(name) {
    const i = NAV.findIndex(n => n.route === name);
    return i >= 0 ? i : Math.max(0, NAV.findIndex(n => n.route === TAB_OF[name]));
  }

  /* ---------- sliding selection pill ----------
     Menus and segmented controls are redrawn with innerHTML, so the selected item's background would jump.
     Before a redraw, capture() notes where each selected item was; apply() then gives every bar one
     indicator under its selected item and, if that moved, glides it over (stretching a little mid-way). */
  const Slide = {
    SEL: '#sidebar nav, #tabbar, #view .subnav, #view .seg',
    each(raw, fn) {
      let seg = 0;
      document.querySelectorAll(this.SEL).forEach(c => {
        const key = c.id === 'tabbar' ? 'tab' : c.classList.contains('subnav') ? 'sub'
          : c.classList.contains('seg') ? `seg:${raw}:${seg++}` : 'side';
        fn(c, key);
      });
    },
    rect(c) {
      const on = c.querySelector(':scope > .on');
      if (!on || !c.offsetWidth) return null; // nothing selected, or the bar is hidden at this width
      return { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
    },
    capture(raw) {
      const out = {};
      this.each(raw, (c, key) => { const r = this.rect(c); if (r) out[key] = r; });
      return out;
    },
    apply(from, raw) {
      // First give every bar its indicator and hide the items' own highlight, then measure. Measuring makes the
      // browser compute styles; a highlight switched off after that fades out, and every switch flickers.
      const bars = [];
      this.each(raw, (c, key) => {
        if (!c.querySelector(':scope > .on')) return;
        let ind = c.querySelector(':scope > .slide-ind');
        if (!ind) {
          ind = document.createElement('span');
          ind.className = 'slide-ind';
          ind.setAttribute('aria-hidden', 'true');
          c.prepend(ind);
        }
        c.classList.add('slides');
        bars.push([c, key, ind]);
      });
      // Width and height writes invalidate layout. Finish all reads before positioning any pill.
      const positions = bars.map(([c, key, ind]) => [this.rect(c), key, ind]);
      positions.forEach(([r, key, ind]) => {
        if (!r) return; // hidden at this width: placed by the resize handler once it shows
        const box = b => ({ width: b.w + 'px', height: b.h + 'px', transform: `translate(${b.x}px, ${b.y}px)` });
        Object.assign(ind.style, box(r));
        const f = from[key];
        if (key === 'tab' || !f || reducedMotion() || !ind.animate || (f.x === r.x && f.y === r.y && f.w === r.w && f.h === r.h)) return;
        const dx = Math.abs(r.x - f.x), dy = Math.abs(r.y - f.y);
        const mid = { x: (f.x + r.x) / 2 - dx * 0.12, y: (f.y + r.y) / 2 - dy * 0.12, w: (f.w + r.w) / 2 + dx * 0.24, h: (f.h + r.h) / 2 + dy * 0.24 };
        ind.animate([box(f), { ...box(mid), offset: 0.45 }, box(r)], { duration: 420, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' });
      });
    },
  };
  // bars change size with the window (and the sidebar / tab bar appear at 900 px): keep the pills under their items
  window.addEventListener('resize', () => { try { Slide.apply({}, App._lastRaw || ''); } catch (err) { /* next render fixes it */ } });

  // Delegate to the same controls Slide paints, including those recreated on refresh.
  const tabbar = document.getElementById('tabbar');
  let gesture = null, tabHash = null;
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));

  function preview(item, x = item.x, y = item.y) {
    const { items, pill } = gesture;
    Object.assign(pill.style, {
      width: item.w + 'px', height: item.h + 'px', transform: `translate(${x}px, ${y}px)`,
    });
    items.forEach(t => t.el.classList.toggle('on', t === item));
  }

  function pointAt(e, dragging) {
    const { bar, items, left, top, vertical } = gesture;
    const x = e.clientX - left, y = e.clientY - top;
    // Distance to the actual hit boxes handles unequal widths and wrapped rows.
    const distance = t => Math.hypot(x - clamp(x, t.x, t.x + t.w), y - clamp(y, t.y, t.y + t.h));
    const item = items.reduce((a, b) => distance(a) <= distance(b) ? a : b);
    bar.classList.toggle('dragging', dragging);
    if (!dragging) preview(item);
    else if (vertical) preview(item, item.x, clamp(y - item.h / 2, items[0].y, items[items.length - 1].y));
    else {
      const row = items.filter(t => t.y === item.y);
      const last = row[row.length - 1];
      preview(item, clamp(x - item.w / 2, row[0].x, last.x + last.w - item.w));
    }
    return item.el;
  }

  document.addEventListener('pointerdown', e => {
    if (gesture || !e.isPrimary || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const bar = e.target.closest(Slide.SEL);
    if (!bar) return;
    const pill = bar.querySelector(':scope > .slide-ind');
    if (!pill) return;
    const items = Array.from(bar.querySelectorAll(':scope > a, :scope > button'), el => ({
      el, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight,
    }));
    const original = items.find(t => t.el.classList.contains('on'));
    if (!original) return;
    const rect = bar.getBoundingClientRect();
    const vertical = bar !== tabbar && !bar.classList.contains('seg') && !bar.classList.contains('subnav');
    bar.setPointerCapture(e.pointerId);
    if (pill.getAnimations) for (const animation of pill.getAnimations()) animation.cancel();
    gesture = { id: e.pointerId, bar, pill, items, original, vertical, start: vertical ? e.clientY : e.clientX,
      left: rect.left + bar.clientLeft, top: rect.top + bar.clientTop };
    pointAt(e, false);
  });
  document.addEventListener('pointermove', e => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const pos = gesture.vertical ? e.clientY : e.clientX;
    if (!gesture.dragging && Math.abs(pos - gesture.start) < 5) return;
    gesture.dragging = true;
    pointAt(e, true);
  });
  function finishTab(e) {
    if (!gesture || gesture.id !== e.pointerId) return;
    const { bar, original } = gesture;
    bar.classList.remove('dragging');
    if (e.type !== 'pointerup') {
      preview(original);
      gesture = null;
      return;
    }
    const el = pointAt(e, false);
    if (!el.hash) {
      // A refresh captures the preview as its starting position. If the action waits for
      // confirmation instead, keep showing the saved value until the user accepts.
      el.click();
      if (bar.isConnected) preview(original);
      gesture = null;
      return;
    }
    gesture = null;
    if (el.hash !== location.hash) {
      tabHash = el.hash;
      location.hash = el.hash;
    }
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(type, finishTab);

  function subnav(name, parts) {
    const g = groupOf(name);
    // only on a section's main pages, not inside an editor or a detail page
    if (!g || (parts.length > 1 && name !== 'report')) return '';
    return `<nav class="subnav" aria-label="Section">${GROUPS[g].map(([r, l]) => `<a draggable="false" href="#/${r}" class="${r === name ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
  }

  /* ---------- errors ---------- */
  const errText = err => (err && (err.stack || err.message)) || String(err);
  function errorView(err) {
    return `<div class="empty card error-card">${icon('x', 'big')}<h2>Something went wrong on this page</h2>
      <p class="muted">Your data hasn't been changed. Go back to the dashboard or reload the app. If it keeps happening, export a backup.</p>
      <div class="row gap-s center wrap">
        <a class="btn primary" href="#/">Dashboard</a>
        <button class="btn ghost" data-act="reload">Reload</button>
        <button class="btn ghost" data-act="export">Export backup</button>
      </div>
      <details class="error-details"><summary>Error details</summary><pre>${H.esc(errText(err))}</pre></details>
    </div>`;
  }
  // Errors outside page rendering (a button handler, a failed promise): a short toast, at most one every 3 s.
  let lastErrorToast = 0;
  function reportError(err) {
    console.error(err);
    if (Date.now() - lastErrorToast < 3000) return;
    lastErrorToast = Date.now();
    UI.toast('Something went wrong: ' + ((err && err.message) || err || 'unknown error'));
  }
  window.addEventListener('error', e => reportError(e.error || e.message));
  window.addEventListener('unhandledrejection', e => reportError(e.reason));

  /** Shown instead of every page while the saved data can't be read (Store.loadError). Nothing is saved meanwhile. */
  // Last-good copies the storage adapter offers (phone: js/mobile.js loadBackups, checked by Store.init)
  const BACKUP_LABEL = { memory: 'the last saved copy', bak: 'the copy from the last time the app started' };
  const backupLabel = b => BACKUP_LABEL[b.kind] || 'a saved copy';
  const workoutsText = n => `${n} workout${n === 1 ? '' : 's'}`;
  function recoveryView(le) {
    const electron = Store.desktop && !Store.desktop.platform;
    const backups = le.backups || [];
    return `<div class="empty card error-card">${icon('x', 'big')}<h2>Your saved data couldn't be opened</h2>
      <p>${H.esc(le.message)}</p>
      <p class="muted">Nothing has been changed or overwritten: the app won't save anything until you choose what to do.</p>
      ${backups.length ? `<div class="row gap-s center wrap">${backups.map((b, i) => `<button class="btn primary" data-act="recovery-use" data-i="${i}">Use ${H.esc(backupLabel(b))} · ${workoutsText(b.sessions)}</button>`).join('')}</div>` : ''}
      <div class="row gap-s center wrap">
        ${le.raw ? '<button class="btn" data-act="recovery-copy">Save a copy of the data</button>' : '<button class="btn" data-act="reload">Try again</button>'}
        <label class="btn primary file-btn">Restore a backup…<input type="file" accept="application/json,.json" data-ch="import" hidden></label>
        <button class="btn danger" data-act="recovery-fresh">Start fresh</button>
      </div>
      ${electron ? `<p class="muted small">The copy made the last time the app started fine is <b>workouts.bak.json</b> in the data folder: choose it with “Restore a backup”.
        <button class="btn sm ghost" data-act="open-data-folder">Open data folder</button></p>` : ''}
    </div>`;
  }

  const App = {
    actions: {},
    inputs: {},
    changes: {},
    route: { name: '', parts: [] },
    on(map) { Object.assign(this.actions, map); },
    onInput(map) { Object.assign(this.inputs, map); },
    onChange(map) { Object.assign(this.changes, map); },
    go(hash) { if (location.hash === '#/' + hash) this.render(); else location.hash = '#/' + hash; },
    render() {
      // A page switch animates with a view transition where the browser has one (Chromium 111+).
      // The DOM update runs inside it, a frame later; it always reads the latest hash, so a render
      // asked for while one is pending is already covered.
      if (this._vt) return;
      const raw = location.hash.replace(/^#\/?/, '');
      const switching = this._lastRaw !== undefined && this._lastRaw !== raw;
      if (switching && document.startViewTransition && !reducedMotion()) {
        const from = navIndex(this.route && this.route.name), to = navIndex(raw.split('/')[0] || '');
        document.documentElement.dataset.navDir = to < from ? 'back' : 'fwd';
        // the transition names (css: .page-switch) exist only while switching: a named element stops the
        // backdrop blur of what's inside it (the session bar) from reaching the wallpaper
        const root = document.documentElement;
        root.classList.add('page-switch');
        const t = this._vt = this._lastVt = document.startViewTransition(() => { this._vt = null; this.paint(true); });
        // a skipped transition (hidden tab, a newer one) still runs the update; don't report it as an error
        [t.ready, t.updateCallbackDone].forEach(p => p && p.catch(() => {}));
        // only the latest switch clears the names: an older one ending must not pull them from under it
        const done = () => { if (this._lastVt === t) root.classList.remove('page-switch'); };
        if (t.finished) t.finished.then(done, done); else done();
        return;
      }
      this.paint();
    },
    /** Draw the current route. `inTransition`: a view transition animates it, so skip the fade-up. */
    paint(inTransition) {
      const raw = location.hash.replace(/^#\/?/, '');
      const parts = raw.split('/').filter(Boolean);
      const name = parts[0] || '';
      this.route = { name, parts };
      const view = Views[name || 'dashboard'] || Views.dashboard;
      const el = document.getElementById('view');
      const keepScroll = this._lastRaw === raw;
      const y = window.scrollY;
      // A page that throws shows an error card instead of a blank screen; the rest of the app keeps working.
      let failed = null;
      const pills = Slide.capture(this._lastRaw);
      try {
        el.innerHTML = Store.loadError ? recoveryView(Store.loadError) : subnav(name, parts) + view.render(parts.slice(1));
      } catch (err) { failed = err; }
      if (!failed && !Store.loadError && view.mount) {
        try { view.mount(el, parts.slice(1)); } catch (err) { failed = err; }
      }
      if (failed) { console.error(failed); el.innerHTML = errorView(failed); }
      // fade-up entrance on first load and when switching pages without a view transition; not on in-page refreshes
      clearTimeout(this._enterT);
      el.classList.remove('enter');
      if (!keepScroll && !inTransition) { void el.offsetWidth; el.classList.add('enter'); this._enterT = setTimeout(() => el.classList.remove('enter'), 900); }
      this._lastRaw = raw;
      window.scrollTo(0, keepScroll ? y : 0);
      try { this.renderNav(); } catch (err) { reportError(err); }
      try { Slide.apply(pills, raw); } catch (err) { reportError(err); }
      let title = '';
      try { title = view.title ? (typeof view.title === 'function' ? view.title(parts.slice(1)) : view.title) + ' · ' : ''; } catch (err) { /* keep the plain title */ }
      document.title = (failed ? 'Error · ' : title) + 'Workout Tracker';
    },
    /** re-render current view without scrolling */
    refresh() { this.render(); },
    renderNav() {
      const cur = this.route.name;
      const active = Store.data.active;
      document.getElementById('sidebar').innerHTML = `
        <div class="brand">${icon('flame')}<span>Workout Tracker</span></div>
        ${active ? `<a href="#/session" class="nav-active ${cur === 'session' ? 'on' : ''}"><span class="pulse"></span><span><b>${H.esc(active.name)}</b><small data-clock-since="${active.start}">${H.fmtDur((Date.now() - active.start) / 1000)}</small></span></a>` : ''}
        <nav>${NAV.map(n => `<a draggable="false" href="#/${n.route}" class="${cur === n.route ? 'on' : ''}">${icon(n.icon)}<span>${n.label}</span></a>`).join('')}</nav>
        <button class="nav-timer" data-act="open-timer">${icon('timer')}<span>Timer</span></button>`;
      const tab = TAB_OF[cur] !== undefined ? TAB_OF[cur] : '';
      if (!tabbar.firstChild) tabbar.innerHTML = NAV.filter(n => n.tab).map(n => `<a draggable="false" href="#/${n.route}">${icon(n.icon)}<span>${n.label}</span></a>`).join('');
      tabbar.querySelectorAll('a').forEach(link => link.classList.toggle('on', link.hash === '#/' + tab));
      const pill = document.getElementById('active-pill');
      if (active && cur !== 'session') {
        pill.hidden = false;
        pill.innerHTML = `<a href="#/session" class="glass tinted interactive"><span class="pulse"></span><b>${H.esc(active.name)}</b><span data-clock-since="${active.start}">${H.fmtDur((Date.now() - active.start) / 1000)}</span><span class="pill-go">Resume ›</span></a>`;
      } else pill.hidden = true;
    },
    applyTheme() {
      const t = Store.data.settings.theme;
      if (t === 'auto') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t);
      document.dispatchEvent(new CustomEvent('theme-applied', { detail: { theme: t } })); // js/mobile.js: status bar
    },
  };
  window.App = App;

  /* ---------- global actions ---------- */
  App.on({
    'open-timer': () => UI.timerModal(),
    'ex-info': el => UI.exerciseInfo(el.dataset.id),
    'fav-toggle': el => { UI.toggleFav(el.dataset.id); const on = (Store.data.favorites || []).includes(el.dataset.id); document.querySelectorAll(`[data-act=fav-toggle][data-id="${CSS.escape(el.dataset.id)}"]`).forEach(b => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); UI.haptic('light'); },
    'timer-add': el => UI.Timer.add(+el.dataset.sec),
    'timer-pause': () => UI.Timer.togglePause(),
    'timer-stop': () => UI.Timer.stop(),
    'go': el => App.go(el.dataset.to),
    'reload': () => location.reload(),
    'recovery-copy': () => {
      const name = `workout-tracker-unreadable-${H.dayKey(new Date())}.json`, text = Store.loadError.raw;
      if (Store.desktop && Store.desktop.shareFile) { Store.desktop.shareFile(name, text, 'application/json'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = name; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    },
    'recovery-fresh': async () => {
      const kept = !!Store.loadError.raw;
      if (!(await UI.confirm(kept
        ? 'Start with empty data? The unreadable data is kept in a separate file on this device, and “Save a copy” lets you keep one elsewhere.'
        : 'Your data file could not be read at all, so no copy of it can be kept. Starting fresh replaces it with empty data.', { ok: 'Start fresh', danger: true, title: 'Start fresh?' }))) return;
      try { await Store.clearLoadError(); }
      catch (e) {
        if (!(await UI.confirm(`Couldn't keep a copy of the unreadable data (${e.message}). Use “Save a copy” first. Start fresh anyway?`, { ok: 'Start fresh anyway', danger: true, title: 'No copy kept' }))) return;
        await Store.clearLoadError({ force: true });
      }
      Store.reset();
      App.go('');
    },
    'recovery-use': async el => {
      const b = (Store.loadError.backups || [])[+el.dataset.i];
      if (!b) return;
      if (!(await UI.confirm(`Use ${backupLabel(b)} (${workoutsText(b.sessions)})? The unreadable data is kept in a separate file on this device.`, { ok: 'Use this copy', title: 'Use a saved copy?' }))) return;
      try { await Store.clearLoadError(); }
      catch (e) {
        if (!(await UI.confirm(`Couldn't keep a copy of the unreadable data (${e.message}). Use “Save a copy” first. Continue anyway?`, { ok: 'Continue anyway', danger: true, title: 'No copy kept' }))) return;
        await Store.clearLoadError({ force: true });
      }
      Store.replace(JSON.parse(b.text));
      App.applyTheme();
      UI.toast(`Restored ${backupLabel(b)}`);
      App.go('');
    },
    'more-menu': () => {
      const m = UI.modal({
        title: 'More',
        body: `<div class="menu-list">
          <a href="#/report" data-modal-close>${icon('report')} Monthly report</a>
          <a href="#/exercises" data-modal-close>${icon('list')} Exercise library</a>
          <button data-act="open-timer" data-modal-close>${icon('timer')} Timer & stopwatch</button>
          <a href="#/settings" data-modal-close>${icon('gear')} Settings & backup</a>
        </div>`,
      });
      return m;
    },
  });

  /* ---------- delegation ---------- */
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a || a.disabled) return;
    const fn = App.actions[a.dataset.act];
    if (fn) { e.preventDefault(); fn(a, e); }
  });
  document.addEventListener('input', e => {
    const t = e.target.closest('[data-in]');
    if (t && App.inputs[t.dataset.in]) App.inputs[t.dataset.in](t, e);
  });
  document.addEventListener('change', e => {
    const t = e.target.closest('[data-ch]');
    if (t && App.changes[t.dataset.ch]) App.changes[t.dataset.ch](t, e);
  });

  // forms never navigate; Save buttons handle them
  document.addEventListener('submit', e => e.preventDefault());

  // live clocks
  setInterval(() => {
    document.querySelectorAll('[data-clock-since]').forEach(el => {
      el.textContent = H.fmtDur((Date.now() - +el.dataset.clockSince) / 1000);
    });
  }, 1000);

  window.addEventListener('hashchange', () => {
    // The pill already supplies the motion. Avoid snapshotting the glass and delaying the new page.
    const direct = location.hash === tabHash;
    tabHash = null;
    if (direct && !App._vt) App.paint(true);
    else App.render();
  });
  window.addEventListener('storage', e => { if (!Store.desktop && e.key && e.key.startsWith('workout-tracker')) { Store.load(); App.render(); } });

  document.addEventListener('DOMContentLoaded', async () => {
    if (Store.desktop) document.documentElement.classList.add('is-desktop');
    await Store.init();
    App.applyTheme();
    Charts.initTooltip();
    App.render();
  });
})();
