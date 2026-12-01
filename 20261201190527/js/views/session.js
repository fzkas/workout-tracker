window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;

  let editing = null; // a cloned past session being edited (#/history/:id/edit)
  const mode = () => (App.route.name === 'history' ? 'edit' : 'live');
  const cur = () => (mode() === 'edit' ? editing : Store.data.active);

  /* ---------- starting sessions ---------- */
  const blankSet = (type = 'N', t = {}) => ({ uid: H.uid(), type, weight: '', reps: '', rir: '', done: false, tw: t.weight || '', tr: t.reps || '', trir: t.rir || '' });

  function makeItem(exId) {
    const prev = H.lastSetsFor(exId);
    const sets = prev ? prev.map(s => blankSet(s.type, { weight: s.weight, reps: s.reps, rir: s.rir })) : [blankSet(), blankSet(), blankSet()];
    return { uid: H.uid(), exId, group: null, rest: Store.data.settings.defaultRest, note: '', sets };
  }

  async function begin(session) {
    if (Store.data.active) {
      const ok = await UI.confirm(`“${Store.data.active.name}” is still in progress. Discard it and start a new workout?`, { ok: 'Discard & start', danger: true });
      if (!ok) { App.go('session'); return; }
    }
    Store.data.active = session;
    Store.save();
    App.go('session');
  }

  function fromTemplate(w) {
    return {
      id: H.uid(), name: w.name, workoutId: w.id, start: Date.now(), end: null, notes: '',
      items: w.items.map(it => ({
        uid: H.uid(), exId: it.exId, group: it.group, rest: it.rest, note: it.note || '',
        sets: it.sets.map(s => blankSet(s.type, s)),
      })),
    };
  }

  function fromSession(s) {
    return {
      id: H.uid(), name: s.name, workoutId: s.workoutId || null, start: Date.now(), end: null, notes: '',
      items: s.items.map(it => ({ uid: H.uid(), exId: it.exId, group: it.group, rest: it.rest, note: it.note || '', sets: it.sets.map(x => blankSet(x.type, x)) })),
    };
  }

  App.on({
    'start-empty': () => begin({ id: H.uid(), name: defaultName(), workoutId: null, start: Date.now(), end: null, notes: '', items: [] }),
    'start-workout': el => { const w = Store.data.workouts.find(x => x.id === el.dataset.id); if (w) begin(fromTemplate(w)); },
    'repeat-session': el => { const s = Store.data.sessions.find(x => x.id === el.dataset.id); if (s) begin(fromSession(s)); },
  });

  function defaultName() {
    const h = new Date().getHours();
    return h < 5 ? 'Night Workout' : h < 12 ? 'Morning Workout' : h < 17 ? 'Afternoon Workout' : 'Evening Workout';
  }

  /* ---------- rendering ---------- */
  function prevText(prev, j) {
    if (!prev || !prev[j]) return '–';
    const p = prev[j];
    const w = H.num(p.weight);
    return `${w ? H.fmtNum(w, 2) + ' × ' : ''}${p.reps || '?'}${p.rir !== '' && p.rir != null ? ` @${p.rir}` : ''}`;
  }

  function itemCard(s, it, i, info, n) {
    const labels = ItemOps.setLabels(it.sets);
    const prev = H.lastSetsFor(it.exId, s.id);
    const u = Store.data.settings.unit;
    const done = it.sets.filter(x => x.done).length;
    return `<div class="card item-card ${info ? 'in-ss' : ''} ${info && info.pos === 1 ? 'ss-first' : ''} ${info && info.last ? 'ss-last' : ''}" data-item="${i}">
      ${info && info.pos === 1 ? `<div class="ss-label">${icon('link')} Superset ${info.letter} · ${info.size} exercises, rest after the last one</div>` : ''}
      ${ItemOps.itemHeader('sess', it, i, info, n, `<span class="item-count">${done}/${it.sets.length}</span><button class="icon-btn" data-act="item-replace" data-ctx="sess" data-i="${i}" aria-label="Replace" data-tip="Replace exercise">${icon('edit')}</button>`)}
      ${ItemOps.itemOptions('sess', it, i, info, n)}
      <div class="sets live-sets">
        <div class="set-row set-head"><span>Set</span><span>Previous</span><span>${u}</span><span>Reps</span><span>RIR</span><span>${icon('check')}</span></div>
        ${it.sets.map((x, j) => {
          const p = prev && prev[j];
          const phW = x.tw || (p && p.weight) || '';
          const phR = x.tr || (p && p.reps) || '';
          return `<div class="set-row t-${x.type} ${x.done ? 'done' : ''}">
            <span><button class="set-badge t-${x.type}" data-act="set-type" data-ctx="sess" data-i="${i}" data-j="${j}" data-tip="${ItemOps.SET_TYPES[x.type]} — tap to change">${labels[j]}</button></span>
            <span class="prev" data-act="set-copy-prev" data-i="${i}" data-j="${j}" data-tip="Tap to copy">${prevText(prev, j)}</span>
            <span><input inputmode="decimal" placeholder="${esc(phW || '0')}" value="${esc(x.weight)}" data-in="sess-set" data-f="weight" data-i="${i}" data-j="${j}" aria-label="Weight"></span>
            <span><input inputmode="numeric" placeholder="${esc(phR || '0')}" value="${esc(x.reps)}" data-in="sess-set" data-f="reps" data-i="${i}" data-j="${j}" aria-label="Reps"></span>
            <span><select data-ch="sess-rir" data-i="${i}" data-j="${j}" aria-label="Reps in reserve" class="${x.rir === '' ? 'empty' : ''}">
              <option value="">${x.trir !== '' && x.trir != null ? esc(x.trir) : '–'}</option>${[0, 1, 2, 3, 4, 5].map(r => `<option value="${r}" ${String(x.rir) === String(r) ? 'selected' : ''}>${r}${r === 5 ? '+' : ''}</option>`).join('')}
            </select></span>
            <span><button class="done-btn ${x.done ? 'on' : ''}" data-act="set-done" data-i="${i}" data-j="${j}" aria-label="${x.done ? 'Mark not done' : 'Mark done'}">${icon('check')}</button></span>
          </div>`;
        }).join('')}
      </div>
      <div class="row gap-s wrap">
        <button class="btn sm ghost" data-act="set-add" data-ctx="sess" data-i="${i}">${icon('plus')} Add set</button>
        <button class="btn sm ghost" data-act="set-add" data-type="D" data-ctx="sess" data-i="${i}">${icon('plus')} Drop set</button>
        <button class="btn sm ghost" data-act="set-add" data-type="W" data-ctx="sess" data-i="${i}">${icon('plus')} Warm-up</button>
        ${it.sets.length ? `<button class="btn sm ghost" data-act="set-remove" data-ctx="sess" data-i="${i}" data-j="${it.sets.length - 1}">${icon('x')} Remove last</button>` : ''}
      </div>
    </div>`;
  }

  function header(s) {
    const st = H.sessionStats(s);
    if (mode() === 'edit') {
      const startLocal = new Date(s.start - new Date(s.start).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      return `<header class="page-head">
        <div><a class="link back" href="#/history/${s.id}">${icon('chevL')} Back</a><h1>Edit workout</h1></div>
        <div class="row gap-s"><a class="btn ghost" href="#/history/${s.id}">Cancel</a><button class="btn primary" data-act="edit-save">${icon('check')} Save changes</button></div>
      </header>
      <div class="card row gap wrap">
        <label class="field grow"><span>Name</span><input data-in="sess-name" value="${esc(s.name)}"></label>
        <label class="field"><span>Started</span><input type="datetime-local" data-ch="edit-start" value="${startLocal}"></label>
        <label class="field"><span>Duration (min)</span><input type="number" min="1" data-ch="edit-dur" value="${Math.round((s.end - s.start) / 60000)}" inputmode="numeric"></label>
      </div>`;
    }
    return `<div class="session-bar">
      <div class="sb-main">
        <input class="sb-name" data-in="sess-name" value="${esc(s.name)}" aria-label="Workout name">
        <div class="sb-stats">
          <span><small>Duration</small><b data-clock-since="${s.start}">${H.fmtDur(st.duration)}</b></span>
          <span><small>Volume</small><b data-live="volume">${H.fmtVol(st.volume)}</b></span>
          <span><small>Sets</small><b data-live="sets">${st.sets}</b></span>
        </div>
      </div>
      <div class="sb-actions">
        <button class="icon-btn" data-act="open-timer" aria-label="Timer" data-tip="Timer & stopwatch">${icon('timer')}</button>
        <button class="btn ghost danger-text" data-act="sess-discard">Discard</button>
        <button class="btn primary" data-act="sess-finish">${icon('check')} Finish</button>
      </div>
    </div>`;
  }

  function renderSession() {
    const s = cur();
    if (!s) {
      return `<div class="empty card">${icon('dumbbell', 'big')}<h2>No workout in progress</h2><p class="muted">Start one from a saved workout or begin an empty session.</p>
        <div class="row gap-s center"><button class="btn primary" data-act="start-empty">${icon('play')} Empty workout</button><a class="btn ghost" href="#/workouts">Choose workout</a></div></div>`;
    }
    const info = ItemOps.info(s.items);
    const n = s.items.length;
    return `${header(s)}
      <div class="items">${s.items.map((it, i) => itemCard(s, it, i, info[i], n)).join('')}</div>
      ${!n ? `<div class="empty card"><p class="muted">Add your first exercise to get going.</p></div>` : ''}
      <div class="row gap-s center mt"><button class="btn primary lg" data-act="items-add" data-ctx="sess">${icon('plus')} Add exercises</button></div>
      <div class="card mt"><label class="field"><span>Workout notes</span><textarea rows="2" data-in="sess-notes" placeholder="How did it feel?">${esc(s.notes || '')}</textarea></label></div>
      ${mode() === 'live' ? `<div class="row gap-s center mt mb-xl"><button class="btn danger" data-act="sess-discard">Discard workout</button><button class="btn primary" data-act="sess-finish">${icon('check')} Finish workout</button></div>` : ''}`;
  }

  Views.session = { title: 'Workout', render: renderSession };
  Views.session.renderEdit = id => {
    if (!editing || editing.id !== id) {
      const s = Store.data.sessions.find(x => x.id === id);
      if (!s) return '<div class="empty card"><h2>Workout not found</h2></div>';
      editing = H.clone(s);
    }
    return renderSession();
  };

  ItemOps.ctx.sess = {
    get: cur,
    save: () => { if (mode() === 'live') Store.save(); },
    makeItem,
    makeSet: (it, type) => {
      const last = it.sets.filter(x => x.type !== 'W').slice(-1)[0];
      if (type === 'D') {
        const w = H.num(last && (last.weight || last.tw));
        return blankSet('D', { weight: w ? String(Math.round(w * 0.8 * 2) / 2) : '', reps: last ? (last.reps || last.tr) : '' });
      }
      if (type === 'W') return blankSet('W');
      return blankSet(type, last ? { weight: last.weight || last.tw, reps: last.reps || last.tr, rir: last.rir || last.trir } : {});
    },
  };

  function updateLive() {
    const s = cur();
    if (!s) return;
    const st = H.sessionStats(s);
    const v = document.querySelector('[data-live=volume]');
    if (v) v.textContent = H.fmtVol(st.volume);
    const c = document.querySelector('[data-live=sets]');
    if (c) c.textContent = st.sets;
  }

  App.onInput({
    'sess-set': el => {
      const s = cur();
      const x = s.items[+el.dataset.i].sets[+el.dataset.j];
      x[el.dataset.f] = el.value;
      ItemOps.ctx.sess.save();
      updateLive();
    },
    'sess-name': el => { cur().name = el.value; ItemOps.ctx.sess.save(); },
    'sess-notes': el => { cur().notes = el.value; ItemOps.ctx.sess.save(); },
  });
  App.onChange({
    'sess-rir': el => {
      const x = cur().items[+el.dataset.i].sets[+el.dataset.j];
      x.rir = el.value;
      el.classList.toggle('empty', el.value === '');
      ItemOps.ctx.sess.save();
    },
    'edit-start': el => { const dur = editing.end - editing.start; editing.start = new Date(el.value).getTime(); editing.end = editing.start + dur; },
    'edit-dur': el => { editing.end = editing.start + Math.max(1, +el.value) * 60000; },
  });

  App.on({
    'set-copy-prev': el => {
      const s = cur();
      const it = s.items[+el.dataset.i];
      const prev = H.lastSetsFor(it.exId, s.id);
      const p = prev && prev[+el.dataset.j];
      if (!p) return;
      const x = it.sets[+el.dataset.j];
      x.weight = p.weight; x.reps = p.reps;
      ItemOps.ctx.sess.save(); App.refresh();
    },
    'set-done': el => {
      const s = cur();
      const i = +el.dataset.i, j = +el.dataset.j;
      const it = s.items[i];
      const x = it.sets[j];
      if (!x.done) {
        // fill empty fields from the placeholders (target / previous)
        const row = el.closest('.set-row');
        const wIn = row.querySelector('[data-f=weight]'), rIn = row.querySelector('[data-f=reps]');
        if (x.weight === '' && wIn.placeholder && wIn.placeholder !== '0') x.weight = wIn.placeholder;
        if (x.reps === '' && rIn.placeholder && rIn.placeholder !== '0') x.reps = String(rIn.placeholder).split('-').pop();
        if (x.reps === '') { UI.toast('Enter reps first'); rIn.focus(); return; }
        x.done = true;
        x.at = Date.now();
        if (mode() === 'live') maybeRest(s, i, j);
      } else {
        x.done = false;
      }
      ItemOps.ctx.sess.save();
      App.refresh();
    },
    'sess-finish': async () => {
      const s = Store.data.active;
      const st = H.sessionStats(s);
      if (!st.sets && !s.items.some(it => it.sets.some(x => x.done))) {
        if (await UI.confirm('No sets were completed. Discard this workout?', { ok: 'Discard', danger: true })) discard();
        return;
      }
      const undone = s.items.reduce((a, it) => a + it.sets.filter(x => !x.done).length, 0);
      const msg = `${H.fmtDurLong(st.duration)} · ${H.fmtVol(st.volume)} · ${st.sets} working sets.` + (undone ? ` ${undone} unfinished set${undone === 1 ? '' : 's'} will be dropped.` : '');
      if (!(await UI.confirm(msg, { ok: 'Finish workout', title: 'Finish workout?' }))) return;
      const done = H.clone(s);
      done.end = Date.now();
      done.items = done.items.map(it => ({ ...it, sets: it.sets.filter(x => x.done) })).filter(it => it.sets.length);
      ItemOps.normalize(done.items);
      Store.data.sessions.push(done);
      Store.data.active = null;
      Store.save();
      UI.Timer.stop();
      UI.toast('Workout saved — nice work!');
      App.go('history/' + done.id);
    },
    'sess-discard': async () => {
      if (await UI.confirm('Discard this workout? Logged sets will be lost.', { ok: 'Discard', danger: true })) discard();
    },
    'edit-save': () => {
      editing.items = editing.items.map(it => ({ ...it, sets: it.sets.filter(x => x.done) })).filter(it => it.sets.length);
      ItemOps.normalize(editing.items);
      const i = Store.data.sessions.findIndex(x => x.id === editing.id);
      Store.data.sessions[i] = editing;
      Store.save();
      const id = editing.id;
      editing = null;
      UI.toast('Workout updated');
      App.go('history/' + id);
    },
  });

  function discard() {
    Store.data.active = null;
    Store.save();
    UI.Timer.stop();
    App.go('');
  }

  /** Start the rest timer after a set unless the next set is a drop set or we're mid-superset. */
  function maybeRest(s, i, j) {
    const it = s.items[i];
    const next = it.sets[j + 1];
    if (next && next.type === 'D') return;
    const info = ItemOps.info(s.items)[i];
    if (info && !info.last) return; // go straight to the next exercise of the superset
    if (it.rest > 0) UI.Timer.start(+it.rest, `Rest · ${H.ex(it.exId).name}`);
  }

  window.addEventListener('hashchange', () => { if (!/^#\/history\/[^/]+\/edit/.test(location.hash)) editing = null; });
})();
