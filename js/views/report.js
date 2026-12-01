window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;

  function delta(cur, prev, fmt = v => H.fmtNum(v)) {
    if (!prev) return cur ? '<span class="delta muted">new</span>' : '';
    const d = ((cur - prev) / prev) * 100;
    if (Math.abs(d) < 0.5) return '<span class="delta muted">± 0%</span>';
    return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(Math.round(d))}%</span><span class="muted small"> vs ${fmt(prev)}</span>`;
  }

  function miniCal(mStart) {
    const byDay = H.sessionsByDay();
    const start = H.startOfWeek(mStart);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = H.addDays(start, i);
      if (i >= 35 && d.getMonth() !== mStart.getMonth()) break;
      const ss = byDay[H.dayKey(d)] || [];
      const out = d.getMonth() !== mStart.getMonth();
      cells.push(`<span class="cal-day sm ${out ? 'out' : ''} ${ss.length && !out ? 'done' : ''}" ${ss.length && !out ? `data-tip="${esc(ss.map(s => s.name).join(', '))}"` : ''}><span>${d.getDate()}</span></span>`);
    }
    return `<div class="cal-grid cal-head">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}</div><div class="cal-grid">${cells.join('')}</div>`;
  }

  function measureChanges(mStart, mEnd) {
    const endKey = H.dayKey(H.addDays(mEnd, -1));
    const startKey = H.dayKey(mStart);
    const rows = H.MEASURE_FIELDS.map(f => {
      const inMonth = H.sortedMeasurements().filter(m => m[f.key] != null && m.date >= startKey && m.date <= endKey);
      if (!inMonth.length) return null;
      const last = inMonth[inMonth.length - 1][f.key];
      const before = H.sortedMeasurements().filter(m => m[f.key] != null && m.date < startKey);
      const base = before.length ? before[before.length - 1][f.key] : inMonth[0][f.key];
      const d = last - base;
      return `<tr><td>${f.label}</td><td class="num">${H.fmtNum(last, 1)} ${H.unitFor(f)}</td><td class="num ${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d > 0 ? '+' : ''}${H.fmtNum(d, 1)}</td></tr>`;
    }).filter(Boolean);
    return rows.length
      ? `<table class="tbl"><thead><tr><th>Measurement</th><th class="num">End of month</th><th class="num">Change</th></tr></thead><tbody>${rows.join('')}</tbody></table>`
      : `<div class="empty-mini">No measurements logged this month. <a class="link" href="#/measurements">Add one</a></div>`;
  }

  Views.report = {
    title: 'Monthly report',
    render(p) {
      let mStart = H.startOfMonth(new Date());
      if (p[0] && /^\d{4}-\d{2}$/.test(p[0])) { const [y, m] = p[0].split('-').map(Number); mStart = new Date(y, m - 1, 1); }
      const mEnd = H.addMonths(mStart, 1);
      const pStart = H.addMonths(mStart, -1);
      const ss = H.sessionsBetween(mStart, mEnd);
      const ps = H.sessionsBetween(pStart, mStart);
      const agg = arr => {
        const st = arr.map(H.sessionStats);
        const s = k => st.reduce((a, x) => a + x[k], 0);
        return { n: arr.length, days: new Set(arr.map(x => H.dayKey(x.start))).size, duration: s('duration'), volume: s('volume'), sets: s('sets'), reps: s('reps') };
      };
      const A = agg(ss), B = agg(ps);
      const key = d => H.dayKey(d).slice(0, 7);
      const label = mStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      const isFuture = mStart > new Date();
      const daysInMonth = new Date(mStart.getFullYear(), mStart.getMonth() + 1, 0).getDate();
      const elapsedDays = mEnd <= new Date() ? daysInMonth : Math.max(1, new Date().getDate());
      const gs = H.groupSets(ss);
      const ms = H.muscleSets(ss);
      const exStats = H.exerciseStats(ss).sort((a, b) => b.sets - a.sets || b.volume - a.volume);
      const prs = H.prsBetween(mStart, mEnd).filter(x => x.prev > 0);
      const longest = ss.slice().sort((a, b) => H.sessionStats(b).duration - H.sessionStats(a).duration)[0];
      const heaviest = ss.slice().sort((a, b) => H.sessionStats(b).volume - H.sessionStats(a).volume)[0];
      const weeks = [];
      let w = H.startOfWeek(mStart);
      while (w < mEnd) {
        const n = H.addDays(w, 7);
        const ws = ss.filter(s => s.start >= +w && s.start < +n);
        weeks.push({ label: `Wk ${w.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`, value: ws.reduce((a, s) => a + H.sessionStats(s).volume, 0), n: ws.length });
        w = n;
      }
      const topGroup = Object.entries(gs).sort((a, b) => b[1] - a[1])[0];
      const leastGroup = Object.entries(gs).sort((a, b) => a[1] - b[1])[0];

      return `<header class="page-head">
          <div><a class="link back" href="#/stats">${icon('chevL')} Statistics</a><h1>Monthly report</h1></div>
          <div class="row gap-s">
            <a class="icon-btn" href="#/report/${key(pStart)}" aria-label="Previous month">${icon('chevL')}</a>
            <span class="month-label">${label}</span>
            <a class="icon-btn ${isFuture || mEnd > new Date() ? 'disabled' : ''}" href="#/report/${key(mEnd)}" aria-label="Next month">${icon('chevR')}</a>
            <button class="btn ghost no-print" data-act="print">Print / PDF</button>
          </div>
        </header>
        ${!ss.length ? `<div class="empty card">${icon('report', 'big')}<h2>No workouts in ${label}</h2><p class="muted">${ps.length ? `You did ${ps.length} workouts the month before.` : 'Log workouts to generate a report.'}</p></div>` : `
        <div class="card report-summary">
          <p class="lead">In <b>${label}</b> you trained on <b>${A.days} of ${elapsedDays}</b> days${mEnd > new Date() ? ' so far' : ''} — ${A.n} workout${A.n === 1 ? '' : 's'}, ${H.fmtDurLong(A.duration)} under the bar and <b>${H.fmtVol(A.volume)}</b> moved.
          ${topGroup && topGroup[1] ? ` Most of your work went to <b>${topGroup[0]}</b> (${topGroup[1]} sets)` : ''}${leastGroup && topGroup && leastGroup[0] !== topGroup[0] ? `, least to <b>${leastGroup[0]}</b> (${leastGroup[1]} sets).` : '.'}
          ${prs.length ? ` You set <b>${prs.length} new record${prs.length === 1 ? '' : 's'}</b>.` : ''}</p>
        </div>
        <div class="tiles tiles-6">
          <div class="tile"><span class="tile-label">Workouts</span><span class="tile-val">${A.n}</span>${delta(A.n, B.n)}</div>
          <div class="tile"><span class="tile-label">Training days</span><span class="tile-val">${A.days}</span>${delta(A.days, B.days)}</div>
          <div class="tile"><span class="tile-label">Total time</span><span class="tile-val">${H.fmtDurLong(A.duration)}</span>${delta(A.duration, B.duration, H.fmtDurLong)}</div>
          <div class="tile"><span class="tile-label">Volume</span><span class="tile-val">${H.fmtVol(A.volume)}</span>${delta(A.volume, B.volume, H.fmtVol)}</div>
          <div class="tile"><span class="tile-label">Working sets</span><span class="tile-val">${H.fmtNum(A.sets)}</span>${delta(A.sets, B.sets)}</div>
          <div class="tile"><span class="tile-label">Avg duration</span><span class="tile-val">${H.fmtDurLong(A.duration / A.n)}</span>${B.n ? delta(A.duration / A.n, B.duration / B.n, H.fmtDurLong) : ''}</div>
        </div>
        <div class="grid-3">
          <div class="card"><div class="card-head"><h2>Training days</h2></div>${miniCal(mStart)}</div>
          <div class="card"><div class="card-head"><h2>Volume by week</h2></div>${Charts.columns(weeks.map(x => ({ label: x.label.replace('Wk ', ''), value: x.value, tip: `${x.label}: ${H.fmtVol(x.value)} · ${x.n} workout${x.n === 1 ? '' : 's'}` })), { height: 200 })}</div>
          <div class="card"><div class="card-head"><h2>Highlights</h2></div>
            <ul class="highlights">
              ${longest ? `<li><span>Longest workout</span><a class="link" href="#/history/${longest.id}">${esc(longest.name)}</a><b>${H.fmtDurLong(H.sessionStats(longest).duration)}</b></li>` : ''}
              ${heaviest ? `<li><span>Highest volume</span><a class="link" href="#/history/${heaviest.id}">${esc(heaviest.name)}</a><b>${H.fmtVol(H.sessionStats(heaviest).volume)}</b></li>` : ''}
              <li><span>Avg per week</span><b>${H.fmtNum(A.n / (elapsedDays / 7), 1)} workouts</b></li>
              <li><span>Reps performed</span><b>${H.fmtNum(A.reps)}</b></li>
            </ul>
          </div>
        </div>
        <div class="grid-2">
          <div class="card"><div class="card-head"><h2>Sets per body group</h2></div>
            ${Charts.barList(Object.keys(ExerciseDB.GROUPS).map(g => ({ label: g, value: gs[g], color: Charts.groupColor(g), display: `${gs[g]}${B.n ? ` (${gs[g] - H.groupSets(ps)[g] >= 0 ? '+' : ''}${gs[g] - H.groupSets(ps)[g]})` : ''}` })))}
            ${B.n ? '<p class="muted small">In brackets: change vs previous month.</p>' : ''}
          </div>
          <div class="card"><div class="card-head"><h2>Muscle map</h2></div>${Charts.bodyMap(ms)}</div>
        </div>
        <div class="card"><div class="card-head"><h2>${icon('trophy')} Personal records</h2><span class="muted small">new best estimated 1RM</span></div>
          ${prs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Exercise</th><th class="num">Best set</th><th class="num">Est. 1RM</th><th class="num">Previous best</th></tr></thead><tbody>
            ${prs.map(x => `<tr><td><a class="link" href="#/exercises/${encodeURIComponent(x.exId)}">${esc(H.ex(x.exId).name)}</a></td><td class="num">${H.fmtNum(H.num(x.bestSet.weight), 2)} × ${esc(x.bestSet.reps)}</td><td class="num">${H.fmtNum(x.best1rm, 1)}</td><td class="num">${H.fmtNum(x.prev, 1)} <span class="delta up">+${H.fmtNum(x.best1rm - x.prev, 1)}</span></td></tr>`).join('')}
          </tbody></table></div>` : '<div class="empty-mini">No new records this month — keep pushing.</div>'}
        </div>
        <div class="grid-2">
          <div class="card"><div class="card-head"><h2>Main exercises</h2></div>${Views.stats.exerciseTable(exStats, 8)}</div>
          <div class="card"><div class="card-head"><h2>Body measurements</h2></div>${measureChanges(mStart, mEnd)}</div>
        </div>`}`;
    },
  };

  App.on({ print: () => window.print() });
})();
