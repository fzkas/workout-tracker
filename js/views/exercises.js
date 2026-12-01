window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;
  const state = { q: '', eq: new Set(), group: '' };

  function listHtml() {
    const items = UI.filterExercises(state);
    const stats = {};
    H.exerciseStats(Store.data.sessions).forEach(s => (stats[s.exId] = s));
    return `<p class="muted small">${items.length} exercise${items.length === 1 ? '' : 's'}</p>` + (items.length ? `<div class="card ex-lib">${items.map(e => `<div class="ex-row lib-row">
        <a class="ex-link" href="#/exercises/${encodeURIComponent(e.id)}">${Charts.exerciseThumb(e)}
        <span class="ex-main"><b>${esc(e.name)}${e.custom ? ' <span class="tag">custom</span>' : ''}</b><span class="tags">${UI.muscleTags(e)}</span></span>
        <span class="muted small nowrap">${stats[e.id] ? `${stats[e.id].sessions}× logged` : ''}</span></a>
        ${UI.infoBtn(e.id, e.name)}
      </div>`).join('')}</div>` : '<div class="empty-mini">No exercises match.</div>');
  }

  function library() {
    return `<header class="page-head"><div><h1>Exercise library</h1><p class="muted">${H.allExercises().length} exercises · filter by equipment and muscle</p></div>
        <button class="btn primary" data-act="ex-new">${icon('plus')} Custom exercise</button></header>
      <div class="card lib-filters">${UI.exerciseFilterBar(state, 'lib')}</div>
      <div data-lib-list>${listHtml()}</div>`;
  }

  function aboutText(e) {
    const info = ExerciseInfo.get(e);
    return `<div class="stack mt-s">
      <p>${esc(info.summary)}${info.note ? ' ' + esc(info.note) : ''}</p>
      ${info.custom ? `<p class="custom-desc">${esc(info.custom)}</p>` : ''}
      ${info.steps.length ? `<div><h3 class="sub">How to do it</h3><ol class="steps">${info.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
      ${info.tip ? `<div class="tipbox">${icon('flame')}<p>${esc(info.tip)}</p></div>` : ''}
    </div>`;
  }

  function detail(id) {
    const e = H.ex(id);
    const sessions = H.sortedSessions().filter(s => s.items.some(it => it.exId === id && it.sets.length));
    const st = H.exerciseStats(sessions).find(x => x.exId === id);
    const u = Store.data.settings.unit;
    const pts = sessions.slice().reverse().map(s => {
      let best = 0, bs = null;
      s.items.filter(it => it.exId === id).forEach(it => it.sets.filter(H.isWorking).forEach(x => { const v = H.e1rm(x.weight, x.reps); if (v > best) { best = v; bs = x; } }));
      return best ? { t: s.start, v: best, tip: `${H.fmtDate(s.start, { month: 'short', day: 'numeric' })}: ${H.fmtNum(best, 1)} ${u} (${bs.weight} × ${bs.reps})` } : null;
    }).filter(Boolean);
    return `<header class="page-head"><div><a class="link back" href="#/exercises">${icon('chevL')} Exercises</a><h1>${esc(e.name)}</h1>
        <p class="muted">${esc(e.equipment)} · ${e.primary.map(m => ExerciseDB.MUSCLES[m]).join(', ')}${e.secondary.length ? ` (+ ${e.secondary.map(m => ExerciseDB.MUSCLES[m]).join(', ')})` : ''}</p></div>
        ${e.custom ? `<div class="row gap-s"><button class="btn ghost" data-act="ex-edit" data-id="${e.id}">${icon('edit')} Edit</button><button class="icon-btn danger" data-act="ex-del" data-id="${e.id}" aria-label="Delete">${icon('trash')}</button></div>` : ''}
      </header>
      <div class="tiles">
        <div class="tile"><span class="tile-label">Times performed</span><span class="tile-val">${st ? st.sessions : 0}</span></div>
        <div class="tile"><span class="tile-label">Best set</span><span class="tile-val">${st && st.bestSet ? `${H.num(st.bestSet.weight) ? H.fmtNum(H.num(st.bestSet.weight), 2) + ' × ' : ''}${esc(st.bestSet.reps)}` : '–'}</span></div>
        <div class="tile"><span class="tile-label">Est. 1RM</span><span class="tile-val">${st && st.best1rm ? H.fmtNum(st.best1rm, 1) + ' ' + u : '–'}</span><span class="tile-sub">Epley formula</span></div>
        <div class="tile"><span class="tile-label">Total volume</span><span class="tile-val">${st ? H.fmtVol(st.volume) : '–'}</span></div>
      </div>
      <div class="grid-2 wide-left">
        <div class="stack">
          ${pts.length ? `<div class="card"><div class="card-head"><h2>Estimated 1RM</h2></div>${Charts.line(pts, { fmt: v => H.fmtNum(v, 0), unit: ' ' + u })}</div>` : ''}
          <div class="card"><div class="card-head"><h2>History</h2></div>
            ${sessions.length ? `<div class="ex-history">${sessions.slice(0, 30).map(s => `<a href="#/history/${s.id}" class="exh-row"><span class="muted small">${H.fmtDate(s.start)}</span><b>${esc(s.name)}</b>
              <span class="exh-sets">${s.items.filter(it => it.exId === id).flatMap(it => it.sets).map(x => `<span class="set-chip t-${x.type}">${H.num(x.weight) ? H.fmtNum(H.num(x.weight), 2) + '×' : ''}${esc(x.reps)}${x.rir !== '' && x.rir != null ? `<small>@${esc(x.rir)}</small>` : ''}</span>`).join('')}</span></a>`).join('')}</div>`
              : '<div class="empty-mini">Not performed yet.</div>'}
          </div>
        </div>
        <div class="card about-card"><div class="card-head"><h2>About this exercise</h2>${UI.infoBtn(e.id, e.name)}</div>${Charts.muscleFigure(e)}${aboutText(e)}</div>
      </div>`;
  }

  Views.exercises = {
    title: p => (p[0] ? H.ex(decodeURIComponent(p[0])).name : 'Exercises'),
    render(p) { return p[0] ? detail(decodeURIComponent(p[0])) : library(); },
    mount(el, p) {
      if (p[0]) return;
      const wrap = el.querySelector('.lib-filters');
      const listEl = el.querySelector('[data-lib-list]');
      const bind = () => {
        const q = wrap.querySelector('[data-lib-q]');
        q.addEventListener('input', () => { state.q = q.value; listEl.innerHTML = listHtml(); });
        wrap.querySelector('[data-lib-group]').addEventListener('change', e => { state.group = e.target.value; listEl.innerHTML = listHtml(); });
      };
      wrap.addEventListener('click', e => {
        const chip = e.target.closest('[data-lib-eq]');
        if (chip) { const v = chip.getAttribute('data-lib-eq'); state.eq.has(v) ? state.eq.delete(v) : state.eq.add(v); }
        else if (e.target.closest('[data-lib-clear]')) state.eq.clear();
        else return;
        wrap.innerHTML = UI.exerciseFilterBar(state, 'lib'); bind(); listEl.innerHTML = listHtml();
      });
      bind();
    },
  };

  App.on({
    'ex-new': async () => { const id = await UI.customExerciseForm(); if (id) App.go('exercises/' + encodeURIComponent(id)); },
    'ex-edit': async el => { const e = Store.data.customExercises.find(x => x.id === el.dataset.id); if (await UI.customExerciseForm(e)) App.refresh(); },
    'ex-del': async el => {
      const used = Store.data.sessions.some(s => s.items.some(it => it.exId === el.dataset.id)) || Store.data.workouts.some(w => w.items.some(it => it.exId === el.dataset.id));
      if (!(await UI.confirm(used ? 'This exercise is used in your workouts/history. Those entries will show as “Unknown exercise”. Delete anyway?' : 'Delete this custom exercise?', { ok: 'Delete', danger: true }))) return;
      Store.data.customExercises = Store.data.customExercises.filter(x => x.id !== el.dataset.id);
      Store.save(); H.rebuildExIndex(); App.go('exercises');
    },
  });
})();
