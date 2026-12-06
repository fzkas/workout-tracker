window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;
  let month = H.startOfMonth(new Date());

  function calendar() {
    const byDay = H.sessionsByDay();
    const first = H.startOfMonth(month);
    const start = H.startOfWeek(first);
    const today = H.dayKey(new Date());
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = H.addDays(start, i);
      if (i >= 35 && d.getMonth() !== first.getMonth()) break;
      const k = H.dayKey(d);
      const ss = byDay[k] || [];
      const out = d.getMonth() !== first.getMonth();
      const tip = ss.length ? `${H.fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' })}: ${ss.map(s => s.name).join(', ')}` : '';
      cells.push(`<button class="cal-day ${out ? 'out' : ''} ${ss.length ? 'done' : ''} ${ss.length > 1 ? 'multi' : ''} ${k === today ? 'today' : ''}" ${ss.length ? `data-act="cal-day" data-day="${k}" data-tip="${esc(tip)}"` : 'tabindex="-1"'} aria-label="${H.fmtDate(d)}${ss.length ? ', ' + ss.length + ' workout(s)' : ''}">
        <span>${d.getDate()}</span>${ss.length > 1 ? `<small>${ss.length}</small>` : ''}</button>`);
    }
    const inMonth = H.sessionsBetween(first, H.addMonths(first, 1));
    const days = new Set(inMonth.map(s => H.dayKey(s.start))).size;
    return `
      <div class="card cal-card">
        <div class="card-head">
          <h2>${month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          <div class="row gap-s">
            <button class="icon-btn" data-act="cal-prev" aria-label="Previous month">${icon('chevL')}</button>
            <button class="btn sm ghost" data-act="cal-today">Today</button>
            <button class="icon-btn" data-act="cal-next" aria-label="Next month">${icon('chevR')}</button>
          </div>
        </div>
        <div class="cal-grid cal-head">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}</div>
        <div class="cal-grid">${cells.join('')}</div>
        <div class="cal-foot"><span><i class="cal-key done"></i>Workout day</span><span><b>${days}</b> training day${days === 1 ? '' : 's'} this month</span></div>
      </div>`;
  }

  function tiles() {
    const now = new Date();
    const wk = H.sessionsBetween(H.startOfWeek(now), H.addDays(H.startOfWeek(now), 7));
    const mStart = H.startOfMonth(now);
    const mo = H.sessionsBetween(mStart, H.addMonths(mStart, 1));
    const sum = (arr, k) => arr.reduce((a, s) => a + H.sessionStats(s)[k], 0);
    const streak = H.weekStreak();
    return `<div class="tiles">
      <div class="tile"><span class="tile-label">This week</span><span class="tile-val">${wk.length}</span><span class="tile-sub">workout${wk.length === 1 ? '' : 's'}</span></div>
      <div class="tile"><span class="tile-label">This month</span><span class="tile-val">${mo.length}</span><span class="tile-sub">${H.fmtDurLong(sum(mo, 'duration'))} trained</span></div>
      <div class="tile"><span class="tile-label">Volume this month</span><span class="tile-val">${H.fmtVol(sum(mo, 'volume'))}</span><span class="tile-sub">${H.fmtNum(sum(mo, 'sets'))} working sets</span></div>
      <div class="tile"><span class="tile-label">Streak</span><span class="tile-val">${streak}</span><span class="tile-sub">week${streak === 1 ? '' : 's'} in a row</span></div>
    </div>`;
  }

  function quickStart() {
    const ws = Store.data.workouts;
    return `<div class="card">
      <div class="card-head"><h2>Start a workout</h2><a class="link" href="#/workouts">Manage</a></div>
      <div class="qs-list">
        ${ws.slice(0, 6).map(w => `<div class="qs-item">
          <div><b>${esc(w.name)}</b><small>${w.items.length} exercise${w.items.length === 1 ? '' : 's'} · ${w.items.reduce((a, i) => a + i.sets.length, 0)} sets</small></div>
          <button class="btn primary sm" data-act="start-workout" data-id="${w.id}">${icon('play')} Start</button>
        </div>`).join('')}
        ${!ws.length ? `<p class="muted">No workouts yet. <a class="link" href="#/workouts/new">Create your first workout</a> or start an empty one.</p>` : ''}
      </div>
      <div class="row gap-s wrap mt">
        <button class="btn" data-act="start-empty">${icon('plus')} Empty workout</button>
        <a class="btn ghost" href="#/workouts/new">${icon('edit')} New template</a>
      </div>
    </div>`;
  }

  function recent() {
    const ss = H.sortedSessions().slice(0, 5);
    return `<div class="card">
      <div class="card-head"><h2>Recent workouts</h2><a class="link" href="#/history">All history</a></div>
      ${ss.length ? `<div class="session-list">${ss.map(sessionRow).join('')}</div>` : '<p class="muted">Finished workouts will appear here.</p>'}
    </div>`;
  }

  function sessionRow(s) {
    const st = H.sessionStats(s);
    return `<a class="session-row" href="#/history/${s.id}">
      <div class="sr-date"><b>${new Date(s.start).getDate()}</b><small>${new Date(s.start).toLocaleDateString(undefined, { month: 'short' })}</small></div>
      <div class="sr-main"><b>${esc(s.name)}</b><small>${H.fmtDurLong(st.duration)} · ${H.fmtVol(st.volume)} · ${st.sets} sets</small></div>
      ${icon('chevR', 'muted')}
    </a>`;
  }

  /** "~14 h" / "~2 days" until a muscle is ready to train hard again. */
  const fmtReady = h => (h < 36 ? `~${h} h` : `~${Math.round(h / 24)} days`);

  /** Recovery: how fatigued each muscle still is from recent workouts. */
  function recovery() {
    const { fatigue: f, readyIn, readyBelow } = H.muscleRecovery();
    const showReady = Store.data.settings.fatigueReadyTime !== false;
    const groups = Object.entries(ExerciseDB.GROUPS).map(([g, ms]) => [g, Math.max(...ms.map(m => f[m])), Math.max(...ms.map(m => readyIn[m]))]);
    const ready = groups.filter(([, v]) => v < readyBelow).map(([g]) => g);
    const tired = groups.filter(([, v]) => v >= readyBelow).sort((a, b) => b[1] - a[1]);
    const tip = (m, v) => `${ExerciseDB.MUSCLES[m]}: ${100 - v}% recovered`
      + (showReady ? (v < readyBelow ? ' · ready to train' : ` · ready to train hard in ${fmtReady(readyIn[m])}`) : '');
    return `<div class="card">
      <div class="card-head"><h2>Recovery</h2><span class="muted small">from your recent workouts</span></div>
      ${Charts.bodyMap(f, { cls: 'recovery', absolute: true, legend: ['Fresh', 'Fatigued'], tip })}
      <div class="recovery-lists">
        <div><small>Ready to train</small><b>${ready.length ? ready.join(', ') : '—'}</b></div>
        ${tired.length ? `<div><small>Still recovering</small><b>${tired.map(([g, v, h]) => showReady ? `${g} ${100 - v}% (${fmtReady(h)})` : `${g} ${100 - v}%`).join(', ')}</b></div>` : ''}
      </div>
      ${showReady ? `<p class="muted small mt">Training a muscle that's still recovering is fine. Treat this as a guide, not a rule.</p>` : ''}
    </div>`;
  }

  /** Active program: what's next. */
  function upNext() {
    const p = H.activeProgram();
    if (!p) return '';
    const pr = H.programProgress(p);
    if (pr.finished) return `<div class="card upnext"><div class="card-head"><h2>${icon('trophy')} ${esc(p.name)} complete</h2><a class="link" href="#/programs">Programs</a></div><p class="muted">All ${pr.total} workouts done. Restart it or pick a new program.</p></div>`;
    return `<div class="card upnext">
      <div class="card-head"><h2>Up next</h2><a class="link" href="#/programs">${esc(p.name)}</a></div>
      <div class="upnext-row">
        <div><b>${pr.routine ? esc(pr.routine.name) : 'Routine missing'}</b><small>Week ${pr.week} of ${p.weeks} · day ${pr.dayInWeek} of ${p.daysPerWeek}${pr.deload ? ' · deload' : ''}</small></div>
        ${pr.routine ? `<button class="btn primary" data-act="program-start" data-id="${p.id}">${icon('play')} Start</button>` : ''}
      </div>
      <div class="progress"><i style="width:${Math.round((pr.done / pr.total) * 100)}%"></i></div>
    </div>`;
  }

  Views.dashboard = {
    title: 'Dashboard',
    render() {
      const h = new Date().getHours();
      const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
      return `
        <header class="page-head">
          <div><h1>${greet}</h1><p class="muted">${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
          <div class="row gap-s">
            <a class="icon-btn phone-only" href="#/settings" aria-label="Settings" data-tip="Settings">${icon('gear')}</a>
            <button class="btn ghost" data-act="open-timer">${icon('timer')} Timer</button>
            ${Store.data.active ? `<a class="btn primary" href="#/session">${icon('play')} Resume workout</a>` : `<button class="btn primary" data-act="start-empty">${icon('play')} Start workout</button>`}
          </div>
        </header>
        ${tiles()}
        <div class="grid-2">
          <div class="stack">${calendar()}${recent()}</div>
          <div class="stack">${upNext()}${quickStart()}${recovery()}</div>
        </div>`;
    },
  };

  Views.dashboard.sessionRow = sessionRow;

  App.on({
    'cal-prev': () => { month = H.addMonths(month, -1); App.refresh(); },
    'cal-next': () => { month = H.addMonths(month, 1); App.refresh(); },
    'cal-today': () => { month = H.startOfMonth(new Date()); App.refresh(); },
    'cal-day': el => {
      const ss = H.sessionsByDay()[el.dataset.day] || [];
      if (ss.length === 1) { App.go('history/' + ss[0].id); return; }
      UI.modal({
        title: H.fmtDate(H.parseDay(el.dataset.day), { weekday: 'long', month: 'long', day: 'numeric' }),
        body: `<div class="session-list">${ss.map(s => sessionRow(s).replace('<a ', '<a data-modal-close ')).join('')}</div>`,
      });
    },
  });
})();
