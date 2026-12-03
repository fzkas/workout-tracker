window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;
  const state = { q: '', eq: new Set(), group: '', fav: false };

  function listHtml() {
    const items = UI.filterExercises(state);
    const stats = {};
    H.exerciseStats(Store.data.sessions).forEach(s => (stats[s.exId] = s));
    return `<p class="muted small">${items.length} exercise${items.length === 1 ? '' : 's'}</p>` + (items.length ? `<div class="card ex-lib">${items.map(e => `<div class="ex-row lib-row">
        <a class="ex-link" href="#/exercises/${encodeURIComponent(e.id)}">${Charts.exerciseThumb(e)}
        <span class="ex-main"><b>${esc(e.name)}${e.custom ? ' <span class="tag">custom</span>' : ''}</b><span class="tags">${UI.muscleTags(e)}</span></span>
        <span class="muted small nowrap">${stats[e.id] ? `${stats[e.id].sessions}× logged` : ''}</span></a>
        ${UI.favBtn(e.id)}${UI.infoBtn(e.id, e.name)}
      </div>`).join('')}</div>` : `<div class="empty-mini">${state.fav ? 'No favorites yet — tap ★ on an exercise.' : 'No exercises match.'}</div>`);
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

  /** Records card: all-time bests with dates, plus best load for each rep count. */
  function recordsCard(id) {
    const e = H.ex(id), r = H.exerciseRecords(id), u = Store.data.settings.unit;
    if (!r.count) return '';
    const d = x => H.fmtDate(x.date, { month: 'short', day: 'numeric', year: 'numeric' });
    const row = (label, val, rec) => rec ? `<li><span>${label}</span><b>${val}</b><a class="muted small" href="#/history/${rec.sessId}">${d(rec)}</a></li>` : '';
    const reps = Object.keys(r.repMax).map(Number).filter(n => n <= 12).sort((a, b) => a - b);
    return `<div class="card"><div class="card-head"><h2>${icon('trophy')} Records</h2><span class="muted small">${r.count} working sets logged</span></div>
      <ul class="records">
        ${row('Est. 1RM', r.e1rm && `${H.fmtNum(r.e1rm.value, 1)} ${u}`, r.e1rm)}
        ${row(r.type === 'wr' ? 'Heaviest weight' : 'Heaviest load', r.load && `${H.fmtNum(r.load.value, 2)} ${u}`, r.load)}
        ${row('Most reps', r.reps && `${r.reps.value} reps`, r.reps)}
        ${row(r.type === 'dist' ? 'Longest duration' : 'Longest hold', r.time && H.fmtClock(r.time.value), r.time)}
        ${row('Longest distance', r.dist && `${H.fmtNum(r.dist.value, 2)} ${Store.data.settings.length === 'in' ? 'mi' : 'km'}`, r.dist)}
        ${row('Best session volume', r.volume && H.fmtVol(r.volume.value), r.volume)}
      </ul>
      ${reps.length ? `<h3 class="sub mt">Best weight by reps</h3><div class="repmax">${reps.map(n => `<div><small>${n} RM</small><b>${H.fmtNum(r.repMax[n].value, 2)}</b></div>`).join('')}</div>` : ''}
    </div>`;
  }

  function detail(id) {
    const e = H.ex(id), t = H.exType(e);
    const sessions = H.sortedSessions().filter(s => s.items.some(it => it.exId === id && it.sets.length));
    const st = H.exerciseStats(sessions).find(x => x.exId === id);
    const u = Store.data.settings.unit;
    // progress chart: est. 1RM for loaded lifts, longest hold for timed, distance for cardio
    const metric = t === 'dur' ? x => H.parseTime(x.time) || 0 : t === 'dist' ? x => H.num(x.dist) || 0 : x => H.setE1rm(x, t);
    const chartTitle = t === 'dur' ? 'Longest hold' : t === 'dist' ? 'Distance' : 'Estimated 1RM';
    const fmtV = t === 'dur' ? v => H.fmtClock(v) : v => H.fmtNum(v, t === 'dist' ? 2 : 0);
    const pts = sessions.slice().reverse().map(s => {
      let best = 0, bs = null;
      s.items.filter(it => it.exId === id).forEach(it => it.sets.filter(H.isWorking).forEach(x => { const v = metric(x); if (v > best) { best = v; bs = x; } }));
      return best ? { t: s.start, v: best, tip: `${H.fmtDate(s.start, { month: 'short', day: 'numeric' })}: ${fmtV(best)} (${H.fmtSet(bs, e)})` } : null;
    }).filter(Boolean);
    return `<header class="page-head"><div><a class="link back" href="#/exercises">${icon('chevL')} Exercises</a><h1>${esc(e.name)}</h1>
        <p class="muted">${esc(e.equipment)} · ${e.primary.map(m => ExerciseDB.MUSCLES[m]).join(', ')}${e.secondary.length ? ` (+ ${e.secondary.map(m => ExerciseDB.MUSCLES[m]).join(', ')})` : ''}</p></div>
        ${e.custom ? `<div class="row gap-s"><button class="btn ghost" data-act="ex-edit" data-id="${e.id}">${icon('edit')} Edit</button><button class="icon-btn danger" data-act="ex-del" data-id="${e.id}" aria-label="Delete">${icon('trash')}</button></div>` : ''}
      </header>
      <div class="tiles">
        <div class="tile"><span class="tile-label">Times performed</span><span class="tile-val">${st ? st.sessions : 0}</span></div>
        <div class="tile"><span class="tile-label">Best set</span><span class="tile-val">${st && st.bestSet ? esc(H.fmtSet(st.bestSet, e)) : '–'}</span></div>
        <div class="tile"><span class="tile-label">${t === 'dur' || t === 'dist' ? 'Logged as' : 'Est. 1RM'}</span><span class="tile-val">${t === 'dur' || t === 'dist' ? esc(H.TYPE_LABEL[t]) : st && st.best1rm ? H.fmtNum(st.best1rm, 1) + ' ' + u : '–'}</span>${t === 'dur' || t === 'dist' ? '' : '<span class="tile-sub">Epley formula</span>'}</div>
        <div class="tile"><span class="tile-label">Total volume</span><span class="tile-val">${st ? H.fmtVol(st.volume) : '–'}</span></div>
      </div>
      <div class="grid-2 wide-left">
        <div class="stack">
          ${pts.length ? `<div class="card"><div class="card-head"><h2>${chartTitle}</h2></div>${Charts.line(pts, { fmt: fmtV, unit: t === 'dur' ? '' : t === 'dist' ? ' ' + (Store.data.settings.length === 'in' ? 'mi' : 'km') : ' ' + u })}</div>` : ''}
          ${recordsCard(id)}
          <div class="card"><div class="card-head"><h2>History</h2></div>
            ${sessions.length ? `<div class="ex-history">${sessions.slice(0, 30).map(s => `<a href="#/history/${s.id}" class="exh-row"><span class="muted small">${H.fmtDate(s.start)}</span><b>${esc(s.name)}</b>
              <span class="exh-sets">${s.items.filter(it => it.exId === id).flatMap(it => it.sets).map(x => `<span class="set-chip t-${x.type}">${x.pr ? icon('trophy') : ''}${esc(H.fmtSet(x, e))}${x.rir !== '' && x.rir != null ? `<small>@${esc(x.rir)}</small>` : ''}</span>`).join('')}</span></a>`).join('')}</div>`
              : '<div class="empty-mini">Not performed yet.</div>'}
          </div>
        </div>
        <div class="card about-card"><div class="card-head"><h2>About this exercise</h2>${UI.infoBtn(e.id, e.name)}</div>${Charts.muscleFigure(e)}${aboutText(e)}</div>
      </div>`;
  }

  Views.exercises = {
    title: p => (p[0] ? H.ex(decodeURIComponent(p[0])).name : 'Exercises'),
    // keep the star buttons and list in sync when a favorite is toggled here
    _fav: document.addEventListener('favorites-changed', () => { const l = document.querySelector('[data-lib-list]'); if (l && state.fav) l.innerHTML = listHtml(); }),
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
        else if (e.target.closest('[data-lib-fav]')) state.fav = !state.fav;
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
