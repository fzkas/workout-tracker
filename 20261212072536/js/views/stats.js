window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;
  const PERIODS = [
    { k: '30', label: '30 days', days: 30 },
    { k: '90', label: '3 months', days: 91 },
    { k: '180', label: '6 months', days: 182 },
    { k: '365', label: '1 year', days: 365 },
    { k: 'all', label: 'All time', days: null },
  ];
  let period = '90';

  function weeklySeries(sessions, from, to, valueFn) {
    // Use local Mondays instead of fixed millisecond intervals across daylight saving changes.
    const groups = new Map();
    for (const s of sessions) {
      const key = +H.startOfWeek(s.start);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
    const out = [];
    for (let w = H.startOfWeek(from); w < to; w = H.addDays(w, 7)) {
      const ss = groups.get(+w) || [];
      out.push({ t: +w, label: H.fmtDate(w, { month: 'short', day: 'numeric' }), value: valueFn(ss), count: ss.length });
    }
    return out;
  }

  /** Top exercises table (shared with the monthly report). */
  function exerciseTable(stats, limit = 10) {
    if (!stats.length) return '<div class="empty-mini">No exercises logged in this period</div>';
    const u = Store.data.settings.unit;
    return `<div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Exercise</th><th class="num">Sessions</th><th class="num">Sets</th><th class="num">Volume</th><th class="num">Best set</th><th class="num">Est. 1RM</th></tr></thead>
      <tbody>${stats.slice(0, limit).map(st => `<tr>
        <td><a class="link" href="#/exercises/${encodeURIComponent(st.exId)}">${esc(H.ex(st.exId).name)}</a></td>
        <td class="num">${st.sessions}</td><td class="num">${st.sets}</td><td class="num">${H.fmtVol(st.volume)}</td>
        <td class="num">${st.bestSet ? `${H.num(st.bestSet.weight) ? H.fmtNum(H.num(st.bestSet.weight), 2) + ' × ' : ''}${esc(st.bestSet.reps)}` : '–'}</td>
        <td class="num">${st.best1rm ? H.fmtNum(st.best1rm, 1) + ' ' + u : '–'}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  function muscleRows(ms) {
    return Object.entries(ms).sort((a, b) => b[1] - a[1]).map(([m, v]) => ({
      label: ExerciseDB.MUSCLES[m], value: v, color: Charts.groupColor(ExerciseDB.MUSCLE_GROUP[m]),
      display: `${H.fmtNum(v, 1)}`, tip: `${ExerciseDB.MUSCLES[m]} (${ExerciseDB.MUSCLE_GROUP[m]}): ${H.fmtNum(v, 1)} sets`,
    }));
  }

  /** This week's working sets per muscle against the target range from Settings. */
  function weeklyTargets() {
    const ms = H.weekMuscleSets();
    const lo = H.num(Store.data.settings.volMin) || 10, hi = Math.max(lo + 1, H.num(Store.data.settings.volMax) || 20);
    const scale = Math.max(hi * 1.25, ...Object.values(ms));
    const day = (new Date().getDay() + 6) % 7 + 1;
    const rows = Object.entries(ExerciseDB.GROUPS).flatMap(([g, list]) => list.map(m => {
      const v = ms[m] || 0;
      const st = v < lo ? 'low' : v > hi ? 'high' : 'ok';
      return `<div class="vt-row" data-tip="${esc(ExerciseDB.MUSCLES[m])}: ${H.fmtNum(v, 1)} sets this week (target ${lo}–${hi})">
        <span class="vt-name"><i class="swatch" style="background:${Charts.groupColor(g)}"></i>${esc(ExerciseDB.MUSCLES[m])}</span>
        <span class="vt-track"><span class="vt-zone" style="left:${(lo / scale) * 100}%;width:${((hi - lo) / scale) * 100}%"></span><span class="vt-fill ${st}" style="width:${Math.min(100, (v / scale) * 100)}%"></span></span>
        <span class="vt-val">${H.fmtNum(v, 1)}</span>
        <span class="vt-st ${st}">${st === 'low' ? 'Low' : st === 'high' ? 'High' : '✓'}</span>
      </div>`;
    })).join('');
    return `<div class="card">
      <div class="card-head"><h2>This week vs target</h2><span class="muted small">day ${day} of 7 · target ${lo}–${hi} sets per muscle</span></div>
      <div class="vt">${rows}</div>
      <p class="muted small mt-s">Shaded band = target range. Primary muscle = 1 set, secondary = ½. Change the range in Settings.</p>
    </div>`;
  }

  Views.stats = {
    title: 'Statistics',
    render() {
      const P = PERIODS.find(p => p.k === period);
      const now = new Date();
      const to = H.addDays(H.startOfDay(now), 1);
      const all = Store.data.sessions;
      const first = !P.days && all.length ? all.reduce((min, s) => Math.min(min, s.start), Infinity) : +now;
      const from = P.days ? H.addDays(to, -P.days) : H.startOfDay(first);
      const ss = H.sessionsBetween(from, to);
      const stats = ss.map(H.sessionStats);
      const sum = k => stats.reduce((a, s) => a + s[k], 0);
      const gs = H.groupSets(ss);
      const ms = H.muscleSets(ss);
      // Use the revision cache only when the range includes every stored workout.
      const ex = H.exerciseStats(ss.length === all.length ? all : ss).sort((a, b) => b.sets - a.sets || b.volume - a.volume);
      const weeks = Math.max(1, (to - from) / (7 * 864e5));
      const groupRows = Object.keys(ExerciseDB.GROUPS).map(g => ({ label: g, value: gs[g], color: Charts.groupColor(g), display: `${gs[g]}`, sub: `· ${H.fmtNum(gs[g] / weeks, 1)}/wk` }));
      const volWeeks = weeklySeries(ss, from, to, w => w.reduce((a, s) => a + H.sessionStats(s).volume, 0));

      return `<header class="page-head">
          <div><h1>Statistics</h1><p class="muted">${H.fmtDate(from)} – ${H.fmtDate(H.addDays(to, -1))}</p></div>
          <div class="row gap-s wrap">
            <div class="seg" role="tablist">${PERIODS.map(p => `<button class="${p.k === period ? 'on' : ''}" data-act="stats-period" data-k="${p.k}">${p.label}</button>`).join('')}</div>
            <a class="btn ghost" href="#/report">${icon('report')} Monthly report</a>
          </div>
        </header>
        ${!ss.length ? `<div class="empty card">${icon('chart', 'big')}<h2>No workouts in this period</h2><p class="muted">Log some workouts (or load sample data in Settings) to see your statistics.</p></div>` : `
        <div class="tiles">
          <div class="tile"><span class="tile-label">Workouts</span><span class="tile-val">${ss.length}</span><span class="tile-sub">${H.fmtNum(ss.length / weeks, 1)} per week</span></div>
          <div class="tile"><span class="tile-label">Time trained</span><span class="tile-val">${H.fmtDurLong(sum('duration'))}</span><span class="tile-sub">avg ${H.fmtDurLong(sum('duration') / ss.length)}</span></div>
          <div class="tile"><span class="tile-label">Total volume</span><span class="tile-val">${H.fmtVol(sum('volume'))}</span><span class="tile-sub">avg ${H.fmtVol(sum('volume') / ss.length)} / workout</span></div>
          <div class="tile"><span class="tile-label">Working sets</span><span class="tile-val">${H.fmtNum(sum('sets'))}</span><span class="tile-sub">${H.fmtNum(sum('reps'))} reps</span></div>
        </div>

        ${weeklyTargets()}

        <div class="grid-2">
          <div class="card">
            <div class="card-head"><h2>Sets per body group</h2><span class="muted small">primary muscles · warm-ups excluded</span></div>
            ${Charts.barList(groupRows)}
          </div>
          <div class="card">
            <div class="card-head"><h2>Muscle distribution</h2></div>
            <div class="split-chart">
              ${Charts.radar(Object.keys(ExerciseDB.GROUPS).map(g => ({ label: g, value: gs[g] })))}
              ${Charts.donut(Object.keys(ExerciseDB.GROUPS).map(g => ({ label: g, value: gs[g], color: Charts.groupColor(g) })), { center: H.fmtNum(Object.values(gs).reduce((a, b) => a + b, 0)), centerSub: 'sets' })}
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-head"><h2>Muscle map</h2><span class="muted small">hover a muscle for its set count</span></div>
            ${Charts.bodyMap(ms)}
          </div>
          <div class="card">
            <div class="card-head"><h2>Sets per muscle</h2>
              <span class="muted small">primary = 1 set, secondary = ½</span></div>
            ${Charts.barList(muscleRows(ms))}
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h2>Main exercises</h2><span class="muted small">ranked by working sets</span></div>
          ${exerciseTable(ex, 12)}
        </div>

        <div class="grid-2">
          <div class="card"><div class="card-head"><h2>Volume per week</h2><span class="muted small">${Store.data.settings.unit}</span></div>${Charts.columns(volWeeks.map(w => ({ label: w.label, value: w.value, tip: `Week of ${w.label}: ${H.fmtVol(w.value)}` })))}</div>
          <div class="card"><div class="card-head"><h2>Workouts per week</h2></div>${Charts.columns(volWeeks.map(w => ({ label: w.label, value: w.count, tip: `Week of ${w.label}: ${w.count} workout${w.count === 1 ? '' : 's'}` })), { fmt: v => String(Math.round(v * 10) / 10) })}</div>
        </div>`}`;
    },
  };

  Views.stats.exerciseTable = exerciseTable;
  Views.stats.muscleRows = muscleRows;
  Views.stats.weeklySeries = weeklySeries;

  App.on({ 'stats-period': el => { period = el.dataset.k; App.refresh(); } });
})();
