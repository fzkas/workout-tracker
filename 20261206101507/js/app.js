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
  function subnav(name, parts) {
    const g = groupOf(name);
    // only on a section's main pages, not inside an editor or a detail page
    if (!g || (parts.length > 1 && name !== 'report')) return '';
    return `<nav class="subnav" aria-label="Section">${GROUPS[g].map(([r, l]) => `<a href="#/${r}" class="${r === name ? 'on' : ''}">${l}</a>`).join('')}</nav>`;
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
  function recoveryView(le) {
    const electron = Store.desktop && !Store.desktop.platform;
    return `<div class="empty card error-card">${icon('x', 'big')}<h2>Your saved data couldn't be opened</h2>
      <p>${H.esc(le.message)}</p>
      <p class="muted">Nothing has been changed or overwritten: the app won't save anything until you choose what to do.</p>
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
      try {
        el.innerHTML = Store.loadError ? recoveryView(Store.loadError) : subnav(name, parts) + view.render(parts.slice(1));
      } catch (err) { failed = err; }
      if (!failed && !Store.loadError && view.mount) {
        try { view.mount(el, parts.slice(1)); } catch (err) { failed = err; }
      }
      if (failed) { console.error(failed); el.innerHTML = errorView(failed); }
      // entrance animation only when switching pages, not on in-page refreshes
      clearTimeout(this._enterT);
      el.classList.remove('enter');
      if (!keepScroll) { void el.offsetWidth; el.classList.add('enter'); this._enterT = setTimeout(() => el.classList.remove('enter'), 900); }
      this._lastRaw = raw;
      window.scrollTo(0, keepScroll ? y : 0);
      try { this.renderNav(); } catch (err) { reportError(err); }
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
        <nav>${NAV.map(n => `<a href="#/${n.route}" class="${cur === n.route ? 'on' : ''}">${icon(n.icon)}<span>${n.label}</span></a>`).join('')}</nav>
        <button class="nav-timer" data-act="open-timer">${icon('timer')}<span>Timer</span></button>`;
      const tab = TAB_OF[cur] !== undefined ? TAB_OF[cur] : '';
      document.getElementById('tabbar').innerHTML = NAV.filter(n => n.tab).map(n => `<a href="#/${n.route}" class="${tab === n.route ? 'on' : ''}">${icon(n.icon)}<span>${n.label}</span></a>`).join('');
      const pill = document.getElementById('active-pill');
      if (active && cur !== 'session') {
        pill.hidden = false;
        pill.innerHTML = `<a href="#/session"><span class="pulse"></span><b>${H.esc(active.name)}</b><span data-clock-since="${active.start}">${H.fmtDur((Date.now() - active.start) / 1000)}</span><span class="pill-go">Resume ›</span></a>`;
      } else pill.hidden = true;
    },
    applyTheme() {
      const t = Store.data.settings.theme;
      if (t === 'auto') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t);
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

  window.addEventListener('hashchange', () => App.render());
  window.addEventListener('storage', e => { if (!Store.desktop && e.key && e.key.startsWith('workout-tracker')) { Store.load(); App.render(); } });

  document.addEventListener('DOMContentLoaded', async () => {
    if (Store.desktop) document.documentElement.classList.add('is-desktop');
    await Store.init();
    App.applyTheme();
    Charts.initTooltip();
    App.render();
  });
})();
