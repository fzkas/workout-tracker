window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;
  let query = '';
  // Draw the newest workouts only (whole months, at least PAGE of them); "Show older workouts" adds more.
  const PAGE = 60;
  let limit = PAGE;

  function list() {
    const q = query.trim().toLowerCase();
    const ss = H.sortedSessions().filter(s => !q || s.name.toLowerCase().includes(q) || s.items.some(it => H.ex(it.exId).name.toLowerCase().includes(q)));
    const months = [];
    let shown = 0;
    for (const s of ss) {
      const k = H.startOfMonth(s.start).getTime();
      let m = months[months.length - 1];
      if (!m || m.k !== k) {
        if (shown >= limit) break; // finish the month we are in, then stop
        months.push((m = { k, items: [] }));
      }
      m.items.push(s);
      shown++;
    }
    const more = ss.length - shown;
    return `<header class="page-head">
        <div><h1>History</h1><p class="muted">${Store.data.sessions.length} workout${Store.data.sessions.length === 1 ? '' : 's'} logged</p></div>
        <div class="search narrow">${icon('search')}<input type="search" placeholder="Search workouts or exercises" value="${esc(query)}" data-in="hist-q"></div>
      </header>
      ${months.length ? months.map(m => {
        const vol = m.items.reduce((a, s) => a + H.sessionStats(s).volume, 0);
        return `<section class="month-block">
          <div class="month-head"><h2>${H.fmtDate(m.k, { month: 'long', year: 'numeric' })}</h2><span class="muted">${m.items.length} workouts · ${H.fmtVol(vol)}</span><a class="link push" href="#/report/${H.dayKey(m.k).slice(0, 7)}">Report</a></div>
          <div class="card session-list">${m.items.map(Views.dashboard.sessionRow).join('')}</div>
        </section>`;
      }).join('') + (more ? `<div class="row center mt"><button class="btn ghost" data-act="hist-more">Show older workouts (${more} more)</button></div>` : '') : `<div class="empty card">${icon('history', 'big')}<h2>${q ? 'Nothing matches' : 'No workouts yet'}</h2><p class="muted">${q ? 'Try a different search.' : 'Finish a workout and it shows up here.'}</p></div>`}`;
  }

  function detail(id) {
    const s = Store.data.sessions.find(x => x.id === id);
    if (!s) return `<div class="empty card"><h2>Workout not found</h2><a class="link" href="#/history">Back to history</a></div>`;
    const st = H.sessionStats(s);
    const info = ItemOps.info(s.items);
    const prs = [];
    const itemsHtml = s.items.map((it, i) => {
      const e = H.ex(it.exId);
      const prevBest = H.bestE1rmBefore(it.exId, s.start);
      const labels = ItemOps.setLabels(it.sets);
      let bestIdx = -1, best = 0;
      const t = H.exType(e);
      it.sets.forEach((x, j) => { if (x.type !== 'W') { const v = H.setE1rm(x, t); if (v > best) { best = v; bestIdx = j; } } });
      const isPR = best > 0 && best > prevBest && prevBest > 0;
      if (isPR) prs.push(e.name);
      const vol = it.sets.reduce((a, x) => a + H.setVolume(x, e), 0);
      return `<div class="card item-card ${info[i] ? 'in-ss' : ''} ${info[i] && info[i].pos === 1 ? 'ss-first' : ''} ${info[i] && info[i].last ? 'ss-last' : ''}">
        <div class="item-head"><div class="item-title">${info[i] ? `<span class="ss-badge">${info[i].letter}${info[i].pos}</span>` : ''}<button type="button" class="thumb-btn" data-act="ex-info" data-id="${esc(it.exId)}" aria-label="About ${esc(e.name)}">${Charts.exerciseThumb(e)}</button><div class="min0"><div class="name-line"><a class="item-name" href="#/exercises/${encodeURIComponent(it.exId)}">${esc(e.name)}</a>${UI.infoBtn(it.exId, e.name)}</div><div class="tags">${UI.muscleTags(e)}</div></div></div>
          <div class="muted small">${H.fmtVol(vol)}</div></div>
        ${it.note ? `<p class="muted small">${esc(it.note)}</p>` : ''}
        <table class="tbl sets-tbl"><thead><tr><th>Set</th><th>${t === 'dist' ? 'Distance · time' : t === 'dur' ? 'Time' : 'Weight × reps'}</th><th>${t === 'dur' || t === 'dist' ? '' : 'Est. 1RM'}</th></tr></thead><tbody>
          ${it.sets.map((x, j) => `<tr class="t-${x.type}"><td><span class="set-badge t-${x.type} static">${labels[j]}</span></td><td>${esc(H.fmtSet(x, e))}</td><td>${H.setE1rm(x, t) ? H.fmtNum(H.setE1rm(x, t), 1) : ''}${x.pr || (j === bestIdx && isPR) ? ` <span class="pr-badge" ${x.pr ? `data-tip="${esc(x.pr.join(' · '))}"` : ''}>${icon('trophy')} PR</span>` : ''}</td></tr>`).join('')}
        </tbody></table>
      </div>`;
    }).join('');

    return `<header class="page-head">
        <div><a class="link back" href="#/history">${icon('chevL')} History</a><h1>${esc(s.name)}</h1>
          <p class="muted">${H.fmtDate(s.start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · ${H.fmtTime(s.start)}–${H.fmtTime(s.end)}</p></div>
        <div class="row gap-s wrap">
          <button class="btn primary" data-act="repeat-session" data-id="${s.id}">${icon('play')} Repeat</button>
          <a class="btn ghost" href="#/history/${s.id}/edit">${icon('edit')} Edit</a>
          <button class="btn ghost" data-act="sess-to-tpl" data-id="${s.id}">${icon('copy')} Save as workout</button>
          <button class="icon-btn danger" data-act="sess-del" data-id="${s.id}" aria-label="Delete" data-tip="Delete workout">${icon('trash')}</button>
        </div>
      </header>
      <div class="tiles">
        <div class="tile"><span class="tile-label">Duration</span><span class="tile-val">${H.fmtDurLong(st.duration)}</span></div>
        <div class="tile"><span class="tile-label">Volume</span><span class="tile-val">${H.fmtVol(st.volume)}</span></div>
        <div class="tile"><span class="tile-label">Working sets</span><span class="tile-val">${st.sets}</span><span class="tile-sub">${H.fmtNum(st.reps)} reps</span></div>
        <div class="tile"><span class="tile-label">Records</span><span class="tile-val">${prs.length}</span><span class="tile-sub">${prs.length ? esc(prs.slice(0, 2).join(', ')) : 'est. 1RM PRs'}</span></div>
      </div>
      <div class="grid-2 wide-left">
        <div class="items">${itemsHtml}${s.notes ? `<div class="card"><h3 class="sub">Notes</h3><p>${esc(s.notes)}</p></div>` : ''}</div>
        <div class="stack"><div class="card"><div class="card-head"><h2>Muscles worked</h2></div>${Charts.bodyMap(H.muscleSets([s]))}
          ${Charts.barList(Object.entries(H.groupSets([s])).map(([g, v]) => ({ label: g, value: v, color: Charts.groupColor(g), display: `${v} set${v === 1 ? '' : 's'}` })))}</div></div>
      </div>`;
  }

  Views.history = {
    title: p => (p[0] ? 'Workout' : 'History'),
    render(p) {
      if (p[0] && p[1] === 'edit') return Views.session.renderEdit(p[0]);
      return p[0] ? detail(p[0]) : list();
    },
    mount(el, p) {
      if (!p[0]) {
        const inp = el.querySelector('[data-in=hist-q]');
        if (inp && query) { inp.focus(); inp.setSelectionRange(query.length, query.length); }
      }
    },
  };

  App.onInput({ 'hist-q': el => { query = el.value; limit = PAGE; App.refresh(); } });

  App.on({
    'hist-more': () => { limit += PAGE * 2; App.refresh(); },
    'sess-del': async el => {
      if (!(await UI.confirm('Delete this workout from your history?', { ok: 'Delete', danger: true }))) return;
      DataIO.removeWithUndo('sessions', el.dataset.id, 'Workout deleted');
      App.go('history');
    },
    'sess-to-tpl': async el => {
      const s = Store.data.sessions.find(x => x.id === el.dataset.id);
      const name = await UI.prompt('Save as workout', s.name, { label: 'Workout name' });
      if (name == null) return;
      const w = {
        id: H.uid(), name: name || s.name, notes: '', created: Date.now(),
        items: s.items.map(it => ({ uid: H.uid(), exId: it.exId, group: it.group, rest: it.rest, note: it.note || '', sets: it.sets.map(x => ({ type: x.type, reps: x.reps, weight: x.weight, rir: x.rir })) })),
      };
      Store.data.workouts.push(w);
      Store.save();
      UI.toast('Saved to your workouts');
    },
  });
})();
