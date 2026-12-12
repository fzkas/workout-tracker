window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;

  /* ---------- built-in templates ----------
   * each exercise: [exerciseId, sets, target (reps range or time), rest seconds] */
  const S = (id, sets, target, rest) => ({ id, sets, target, rest });
  const TEMPLATES = [
    {
      key: 'fullbody', name: 'Full Body', daysPerWeek: 3, weeks: 8,
      blurb: '3 days a week, alternating A/B. Great for beginners and busy weeks.',
      routines: [
        { name: 'Full Body A', ex: [S('squat-barbell', 3, '5-8', 150), S('bench-press-barbell', 3, '5-8', 150), S('bent-over-row-barbell', 3, '6-10', 120), S('overhead-press-dumbbell', 2, '8-12', 90), S('plank', 2, '0:45', 60)] },
        { name: 'Full Body B', ex: [S('romanian-deadlift-barbell', 3, '6-10', 150), S('incline-bench-press-dumbbell', 3, '8-10', 120), S('lat-pulldown-cable', 3, '8-12', 90), S('bulgarian-split-squat-dumbbell', 2, '8-12', 90), S('hanging-leg-raise', 2, '10-15', 60)] },
      ],
    },
    {
      key: 'upperlower', name: 'Upper / Lower', daysPerWeek: 4, weeks: 8,
      blurb: '4 days a week. Each muscle twice a week with plenty of volume.',
      routines: [
        { name: 'Upper A', ex: [S('bench-press-barbell', 4, '5-8', 150), S('bent-over-row-barbell', 4, '6-10', 120), S('overhead-press-barbell', 3, '6-10', 120), S('lat-pulldown-cable', 3, '8-12', 90), S('bicep-curl-ez-bar', 2, '10-12', 60), S('triceps-pushdown-cable', 2, '10-12', 60)] },
        { name: 'Lower A', ex: [S('squat-barbell', 4, '5-8', 180), S('romanian-deadlift-barbell', 3, '6-10', 150), S('leg-press-machine', 3, '10-12', 120), S('lying-leg-curl-machine', 3, '10-12', 75), S('standing-calf-raise-machine', 3, '12-15', 60)] },
        { name: 'Upper B', ex: [S('incline-bench-press-dumbbell', 3, '8-10', 120), S('pull-up', 3, '6-10', 120), S('seated-cable-row-cable', 3, '8-12', 90), S('lateral-raise-dumbbell', 3, '12-15', 60), S('hammer-curl-dumbbell', 2, '10-12', 60), S('overhead-triceps-extension-cable', 2, '10-12', 60)] },
        { name: 'Lower B', ex: [S('deadlift-barbell', 3, '3-5', 180), S('front-squat-barbell', 3, '6-8', 150), S('walking-lunge-dumbbell', 2, '10-12', 90), S('seated-leg-curl-machine', 3, '10-12', 75), S('hanging-leg-raise', 3, '10-15', 60)] },
      ],
    },
    {
      key: 'ppl', name: 'Push / Pull / Legs', daysPerWeek: 6, weeks: 6,
      blurb: '6 days a week (or 3 and run it twice as long). High volume for experienced lifters.',
      routines: [
        { name: 'Push', ex: [S('bench-press-barbell', 4, '5-8', 150), S('overhead-press-barbell', 3, '6-10', 120), S('incline-bench-press-dumbbell', 3, '8-12', 90), S('lateral-raise-dumbbell', 3, '12-15', 60), S('triceps-pushdown-cable', 3, '10-12', 60)] },
        { name: 'Pull', ex: [S('deadlift-barbell', 3, '3-5', 180), S('pull-up', 3, '6-10', 120), S('seated-cable-row-cable', 3, '8-12', 90), S('face-pull-cable', 3, '15', 60), S('bicep-curl-dumbbell', 3, '10-12', 60)] },
        { name: 'Legs', ex: [S('squat-barbell', 4, '5-8', 180), S('romanian-deadlift-barbell', 3, '6-10', 150), S('leg-press-machine', 3, '10-12', 120), S('lying-leg-curl-machine', 3, '10-12', 75), S('standing-calf-raise-machine', 4, '12-15', 60)] },
      ],
    },
  ];

  /** Create the template's routines (prefixed with the program name) and the program itself. */
  function createFromTemplate(t) {
    const routineIds = t.routines.map(r => {
      const w = {
        id: H.uid(), name: `${r.name}`, notes: `Part of the ${t.name} program`, created: Date.now(),
        items: r.ex.filter(e => H.ex(e.id).name !== 'Unknown exercise').map(e => {
          const timed = /:/.test(e.target);
          return { uid: H.uid(), exId: e.id, group: null, rest: e.rest, note: '', sets: Array.from({ length: e.sets }, () => (timed ? { type: 'N', time: e.target, weight: '' } : { type: 'N', reps: e.target, weight: '' })) };
        }),
      };
      Store.data.workouts.push(w);
      return w.id;
    });
    return addProgram({ name: t.name, routineIds, daysPerWeek: t.daysPerWeek, weeks: t.weeks, deload: true });
  }

  function addProgram(p) {
    (Store.data.programs || (Store.data.programs = [])).forEach(x => (x.active = false));
    const prog = { id: H.uid(), created: Date.now(), active: true, ...p };
    Store.data.programs.push(prog);
    Store.save();
    return prog;
  }

  function programCard(p) {
    const pr = H.programProgress(p);
    const pct = Math.round((pr.done / pr.total) * 100);
    const names = p.routineIds.map(id => (Store.data.workouts.find(w => w.id === id) || { name: 'Deleted routine' }).name);
    return `<div class="card prog-card ${p.active ? 'is-active' : ''}">
      <div class="card-head"><h2>${esc(p.name)}${p.active ? ' <span class="tag">Active</span>' : ''}</h2>
        <div class="row gap-s">
          ${p.active ? `<button class="btn sm ghost" data-act="program-pause" data-id="${p.id}">Pause</button>` : `<button class="btn sm ghost" data-act="program-activate" data-id="${p.id}">Make active</button>`}
          <button class="icon-btn danger" data-act="program-del" data-id="${p.id}" aria-label="Delete program">${icon('trash')}</button>
        </div>
      </div>
      <p class="muted small">${p.daysPerWeek} days/week · ${p.weeks} weeks${p.deload ? ' · last week is a deload' : ''} · rotation: ${esc(names.join(' → '))}</p>
      <div class="weeks">${Array.from({ length: p.weeks }, (_, i) => {
        const wkDone = Math.max(0, Math.min(p.daysPerWeek, pr.done - i * p.daysPerWeek));
        return `<div class="wk ${i + 1 === pr.week && !pr.finished ? 'cur' : ''} ${p.deload && i + 1 === p.weeks ? 'deload' : ''}" data-tip="Week ${i + 1}${p.deload && i + 1 === p.weeks ? ' (deload)' : ''}: ${wkDone}/${p.daysPerWeek}">
          <small>W${i + 1}</small><span>${Array.from({ length: p.daysPerWeek }, (_, d) => `<i class="${d < wkDone ? 'on' : ''}"></i>`).join('')}</span></div>`;
      }).join('')}</div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="row gap-s wrap mt-s">
        ${pr.finished
          ? `<span class="muted">Completed — ${pr.total} workouts 🎉</span><button class="btn primary" data-act="program-restart" data-id="${p.id}">Run it again</button>`
          : `<span class="grow"><b>Next:</b> ${pr.routine ? esc(pr.routine.name) : '—'} <span class="muted small">(week ${pr.week}, day ${pr.dayInWeek}${pr.deload ? ', deload' : ''})</span></span>
             ${pr.routine ? `<button class="btn primary" data-act="program-start" data-id="${p.id}">${icon('play')} Start</button>` : ''}`}
      </div>
    </div>`;
  }

  Views.programs = {
    title: 'Programs',
    render() {
      const ps = Store.data.programs || [];
      return `<header class="page-head">
          <div><h1>Programs</h1><p class="muted">Multi-week plans: routines in rotation, with an optional lighter deload week at the end.</p></div>
          <button class="btn primary" data-act="program-new">${icon('plus')} New program</button>
        </header>
        ${ps.length ? `<div class="stack">${ps.slice().sort((a, b) => b.active - a.active || b.created - a.created).map(programCard).join('')}</div>` : ''}
        <h3 class="sub mt">Start from a template</h3>
        <div class="card-grid">${TEMPLATES.map(t => `<div class="card tpl-prog">
          <h2>${esc(t.name)}</h2>
          <p class="muted small">${esc(t.blurb)}</p>
          <ul class="tpl-ex">${t.routines.map(r => `<li><b>${esc(r.name)}</b>&nbsp;<span class="muted">· ${r.ex.length} exercises</span></li>`).join('')}</ul>
          <div class="row gap-s mt-auto"><span class="muted small grow">${t.daysPerWeek}×/week · ${t.weeks} weeks</span><button class="btn" data-act="program-template" data-key="${t.key}">Use template</button></div>
        </div>`).join('')}</div>`;
    },
  };

  function programForm() {
    const ws = Store.data.workouts;
    if (!ws.length) { UI.toast('Create a routine first, or use a template'); return; }
    const m = UI.modal({
      title: 'New program', wide: true,
      body: `<form class="stack">
        <label class="field"><span>Name</span><input name="name" placeholder="e.g. Winter strength block" autofocus></label>
        <div class="field"><span>Routines in rotation (tap in order)</span><div class="chips" data-pf-routines>${ws.map(w => `<button type="button" class="chip" data-pf-r="${w.id}">${esc(w.name)}</button>`).join('')}</div>
          <small class="muted" data-pf-order>None selected</small></div>
        <div class="row gap wrap">
          <label class="field grow"><span>Days per week</span><select name="days">${[2, 3, 4, 5, 6].map(d => `<option ${d === 3 ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
          <label class="field grow"><span>Weeks</span><select name="weeks">${[4, 5, 6, 8, 10, 12].map(d => `<option ${d === 6 ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
        </div>
        <label class="check"><input type="checkbox" name="deload" checked> Make the last week a deload (half the sets, ~90 % weight)</label>
      </form>`,
      footer: `<button class="btn ghost" data-modal-close>Cancel</button><button class="btn primary" data-pf-save>Create program</button>`,
    });
    const order = [];
    const draw = () => {
      m.el.querySelectorAll('[data-pf-r]').forEach(b => {
        const i = order.indexOf(b.dataset.pfR);
        b.classList.toggle('on', i >= 0);
        b.textContent = (i >= 0 ? `${i + 1}. ` : '') + ws.find(w => w.id === b.dataset.pfR).name;
      });
      m.el.querySelector('[data-pf-order]').textContent = order.length ? order.map(id => ws.find(w => w.id === id).name).join(' → ') : 'None selected';
    };
    m.el.addEventListener('click', e => {
      const b = e.target.closest('[data-pf-r]');
      if (b) { const i = order.indexOf(b.dataset.pfR); i >= 0 ? order.splice(i, 1) : order.push(b.dataset.pfR); draw(); }
      if (e.target.closest('[data-pf-save]')) {
        const f = m.el.querySelector('form');
        if (!order.length) { UI.toast('Pick at least one routine'); return; }
        addProgram({ name: f.name.value.trim() || 'My program', routineIds: order.slice(), daysPerWeek: +f.days.value, weeks: +f.weeks.value, deload: f.deload.checked });
        m.close();
        UI.toast('Program created and set as active');
        App.refresh();
      }
    });
  }

  App.on({
    'program-new': () => programForm(),
    'program-template': async el => {
      const t = TEMPLATES.find(x => x.key === el.dataset.key);
      if (!(await UI.confirm(`This adds ${t.routines.length} routines (${t.routines.map(r => r.name).join(', ')}) to your workouts and makes “${t.name}” your active program.`, { ok: 'Create program', title: t.name }))) return;
      createFromTemplate(t);
      UI.toast(`${t.name} is ready — start it from the Dashboard or here`);
      App.refresh();
    },
    'program-start': el => {
      const p = Store.data.programs.find(x => x.id === el.dataset.id);
      const pr = H.programProgress(p);
      if (!pr.routine) return;
      Views.session.begin(Views.session.fromTemplate(pr.routine, { programId: p.id, deload: pr.deload, name: `${pr.routine.name} · W${pr.week}` }));
    },
    'program-activate': el => { Store.data.programs.forEach(x => (x.active = x.id === el.dataset.id)); Store.save(); App.refresh(); },
    'program-pause': el => { const p = Store.data.programs.find(x => x.id === el.dataset.id); p.active = false; Store.save(); App.refresh(); },
    'program-restart': el => {
      const p = Store.data.programs.find(x => x.id === el.dataset.id);
      // past sessions stay in history but no longer count towards this run
      Store.data.sessions.forEach(s => { if (s.programId === p.id) s.programId = p.id + ':done'; });
      Store.data.programs.forEach(x => (x.active = x.id === p.id));
      Store.save(); App.refresh();
    },
    'program-del': async el => {
      const p = Store.data.programs.find(x => x.id === el.dataset.id);
      if (!(await UI.confirm(`Delete the program “${p.name}”? Its routines and your logged workouts are kept.`, { ok: 'Delete', danger: true }))) return;
      // if another program was started meanwhile, the restored one comes back inactive
      DataIO.removeWithUndo('programs', p.id, `“${p.name}” deleted`, (item, list) => { if (list.some(x => x !== item && x.active)) item.active = false; });
      App.refresh();
    },
  });

  Views.programs.TEMPLATES = TEMPLATES;
})();
