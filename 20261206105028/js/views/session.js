window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;

  let editing = null; // a cloned past session being edited (#/history/:id/edit)
  let editingFrom = ''; // the same session as JSON when editing began, to spot unsaved changes
  /** ms timestamp → value for <input type="datetime-local"> (local time) */
  const localInput = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const mode = () => (App.route.name === 'history' ? 'edit' : 'live');
  const cur = () => (mode() === 'edit' ? editing : Store.data.active);

  // set field -> target key used for placeholders
  const TKEY = { weight: 'tw', reps: 'tr', time: 'tt', dist: 'td' };

  /* ---------- starting sessions ---------- */
  const blankSet = (type = 'N', t = {}) => ({
    uid: H.uid(), type, weight: '', reps: '', time: '', dist: '', rir: '', done: false,
    tw: t.weight || '', tr: t.reps || '', tt: t.time || '', td: t.dist || '', trir: t.rir || '',
  });

  /** Apply a progression suggestion to an item's working-set targets (keeps explicit template weights). */
  function applySuggestion(item, keepWeights = false) {
    const first = item.sets.find(x => x.type !== 'W') || {};
    const sug = H.suggestNext(item.exId, first.tr);
    if (!sug) return item;
    item.sug = sug.note;
    item.sets.forEach(x => {
      if (x.type === 'W' || x.type === 'D') return;
      if (sug.weight != null && sug.weight !== '' && !(keepWeights && x.tw)) x.tw = sug.weight;
      if (sug.reps) x.tr = sug.reps;
      if (sug.time) x.tt = sug.time;
    });
    return item;
  }

  function makeItem(exId) {
    const prev = H.lastSetsFor(exId);
    const sets = prev ? prev.map(s => blankSet(s.type, s)) : [blankSet(), blankSet(), blankSet()];
    return applySuggestion({ uid: H.uid(), exId, group: null, rest: Store.data.settings.defaultRest, note: '', sets });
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

  function fromTemplate(w, opts = {}) {
    const s = {
      id: H.uid(), name: opts.name || w.name, workoutId: w.id, start: Date.now(), end: null, notes: '',
      programId: opts.programId || null, deload: !!opts.deload,
      items: w.items.map(it => applySuggestion({
        uid: H.uid(), exId: it.exId, group: it.group, rest: it.rest, note: it.note || '',
        sets: it.sets.map(x => blankSet(x.type, x)),
      }, true)),
    };
    if (opts.deload) Views.session.deload(s);
    return s;
  }

  function fromSession(s) {
    return {
      id: H.uid(), name: s.name, workoutId: s.workoutId || null, start: Date.now(), end: null, notes: '',
      items: s.items.map(it => applySuggestion({ uid: H.uid(), exId: it.exId, group: it.group, rest: it.rest, note: it.note || '', sets: it.sets.map(x => blankSet(x.type, x)) })),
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

  /* ---------- PRs ---------- */
  /** Re-flag PRs for one exercise in the session, in the order the sets were completed. */
  function recomputePRs(s, exId) {
    const recs = H.exerciseRecords(exId, { excludeId: s.id });
    const sets = [];
    s.items.forEach(it => { if (it.exId === exId) it.sets.forEach(x => { if (x.done) sets.push(x); else delete x.pr; }); });
    sets.sort((a, b) => (a.at || 0) - (b.at || 0));
    const seen = [];
    sets.forEach(x => {
      const r = seen.length ? H.exerciseRecords(exId, { excludeId: s.id, extraSets: seen }) : recs;
      const k = H.prKinds(x, exId, r);
      if (k.length) x.pr = k; else delete x.pr;
      seen.push(x);
    });
  }

  /* ---------- rendering ---------- */
  /** Previous set matching this one: warm-ups pair with previous warm-ups, working sets with working sets. */
  function prevFor(prev, sets, j) {
    if (!prev || !sets[j]) return null;
    const isW = sets[j].type === 'W';
    const k = sets.slice(0, j).filter(x => (x.type === 'W') === isW).length;
    return prev.filter(p => (p.type === 'W') === isW)[k] || null;
  }
  const prevText = (p, e) => (p ? H.fmtSet(p, e, true) : '–');

  function itemCard(s, it, i, info, n) {
    const e = H.ex(it.exId), t = H.exType(e), F = H.typeFields(t);
    const labels = ItemOps.setLabels(it.sets);
    const prev = H.lastSetsFor(it.exId, s.id);
    const done = it.sets.filter(x => x.done).length;
    const ph = (x, f, p) => esc(x[TKEY[f]] || (p && p[f]) || (f === 'time' ? '0:00' : '0'));
    const sugCls = x => (it.sug && x.type !== 'W' && x.type !== 'D' ? 'sug' : '');
    return `<div class="card item-card ${info ? 'in-ss' : ''} ${info && info.pos === 1 ? 'ss-first' : ''} ${info && info.last ? 'ss-last' : ''}" data-item="${i}">
      ${info && info.pos === 1 ? `<div class="ss-label">${icon('link')} Superset ${info.letter} · ${info.size} exercises, rest after the last one</div>` : ''}
      ${ItemOps.itemHeader('sess', it, i, info, n, `<span class="item-count">${done}/${it.sets.length}</span><button class="icon-btn" data-act="item-replace" data-ctx="sess" data-i="${i}" aria-label="Replace" data-tip="Replace exercise">${icon('edit')}</button>`)}
      ${it.sug && mode() === 'live' ? `<div class="sug-line">${icon('trend')} <span>Progression: <b>${esc(it.sug)}</b> vs last time</span></div>` : ''}
      ${ItemOps.itemOptions('sess', it, i, info, n)}
      <div class="sets live-sets">
        <div class="set-row set-head"><span>Set</span><span>Previous</span><span>${F.aLabel}</span><span>${F.bLabel}</span><span>${icon('check')}</span></div>
        ${it.sets.map((x, j) => {
          const p = prevFor(prev, it.sets, j);
          return `<div class="set-row t-${x.type} ${x.done ? 'done' : ''} ${x.pr ? 'is-pr' : ''}" data-i="${i}" data-j="${j}">
            <span><button class="set-badge t-${x.type}" data-act="set-type" data-ctx="sess" data-i="${i}" data-j="${j}" data-tip="${ItemOps.SET_TYPES[x.type]} — tap to change">${labels[j]}</button></span>
            <span class="prev" data-act="set-copy-prev" data-i="${i}" data-j="${j}" data-tip="Tap to copy">${x.pr ? `<span class="pr-mark" data-tip="${esc(x.pr.join(' · '))}">${icon('trophy')}</span>` : ''}${esc(prevText(p, e))}</span>
            <span><input class="${sugCls(x)}" inputmode="decimal" placeholder="${ph(x, F.a, p)}" value="${esc(x[F.a])}" data-in="sess-set" data-f="${F.a}" data-i="${i}" data-j="${j}" aria-label="${F.aLabel}"></span>
            <span><input class="${sugCls(x)}" inputmode="${F.b === 'time' ? 'text' : 'numeric'}" placeholder="${ph(x, F.b, p)}" value="${esc(x[F.b])}" data-in="sess-set" data-f="${F.b}" data-i="${i}" data-j="${j}" aria-label="${F.bLabel}"></span>
            <span><button class="done-btn ${x.done ? 'on' : ''}" data-act="set-done" data-i="${i}" data-j="${j}" aria-label="${x.done ? 'Mark not done' : 'Mark done'}">${icon('check')}</button></span>
          </div>`;
        }).join('')}
      </div>
      <div class="row gap-s wrap">
        <button class="btn sm ghost" data-act="set-add" data-ctx="sess" data-i="${i}">${icon('plus')} Set</button>
        <button class="btn sm ghost" data-act="set-add" data-type="D" data-ctx="sess" data-i="${i}">${icon('plus')} Drop set</button>
        ${t === 'wr' || t === 'bw' ? `<button class="btn sm ghost" data-act="warmups" data-i="${i}">${icon('flame')} Warm-ups</button>` : ''}
      </div>
    </div>`;
  }

  const isBarbell = e => ['Barbell', 'EZ Bar', 'Trap Bar', 'Smith Machine'].includes(e.equipment) && H.exType(e) === 'wr';

  function header(s) {
    const st = H.sessionStats(s);
    if (mode() === 'edit') {
      const startLocal = localInput(s.start);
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
    const prs = s.items.reduce((a, it) => a + it.sets.filter(x => x.pr).length, 0);
    return `<div class="session-bar glass">
      <div class="sb-main">
        <input class="sb-name" data-in="sess-name" value="${esc(s.name)}" aria-label="Workout name">
        <div class="sb-stats">
          <span><small>Duration</small><b data-clock-since="${s.start}">${H.fmtDur(st.duration)}</b></span>
          <span><small>Volume</small><b data-live="volume">${H.fmtVol(st.volume)}</b></span>
          <span><small>Sets</small><b data-live="sets">${st.sets}</b></span>
          ${prs ? `<span><small>PRs</small><b class="pr-count">${icon('trophy')} ${prs}</b></span>` : ''}
        </div>
        ${s.deload ? '<span class="tag">Deload week · lighter on purpose</span>' : ''}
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

  Views.session = { title: 'Workout', render: renderSession, mount: () => bindSwipe() };
  Views.session.renderEdit = id => {
    if (!editing || editing.id !== id) {
      const s = Store.data.sessions.find(x => x.id === id);
      if (!s) return '<div class="empty card"><h2>Workout not found</h2></div>';
      editing = H.clone(s);
      editingFrom = JSON.stringify(editing);
    }
    return renderSession();
  };
  Views.session.fromTemplate = fromTemplate;
  Views.session.begin = begin;
  /** Deload: about half the working sets, ~90 % of the suggested weight. */
  Views.session.deload = s => {
    s.items.forEach(it => {
      const work = it.sets.filter(x => x.type !== 'W');
      const keep = Math.max(1, Math.ceil(work.length / 2));
      let k = 0;
      it.sets = it.sets.filter(x => x.type === 'W' || k++ < keep);
      it.sets.forEach(x => { const w = H.num(x.tw); if (w) x.tw = String(Math.round(w * 0.9 / 2.5) * 2.5); });
      it.sug = 'deload';
    });
    return s;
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
      return blankSet(type, last ? { weight: last.weight || last.tw, reps: last.reps || last.tr, time: last.time || last.tt, dist: last.dist || last.td, rir: last.rir || last.trir } : {});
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
    'edit-start': el => {
      const t = el.value ? new Date(el.value).getTime() : NaN;
      if (isNaN(t)) { UI.toast('Enter a valid start date and time'); el.value = localInput(editing.start); return; }
      const dur = editing.end - editing.start;
      editing.start = t; editing.end = t + dur;
    },
    'edit-dur': el => {
      const min = Math.round(H.num(el.value));
      if (!(min >= 1)) { UI.toast('Duration must be at least 1 minute'); el.value = Math.round((editing.end - editing.start) / 60000); return; }
      editing.end = editing.start + min * 60000;
    },
  });

  /** Mark a set done (filling empty fields from targets/previous). Returns false if it can't be completed. */
  function completeSet(s, i, j) {
    const it = s.items[i];
    const x = it.sets[j];
    const e = H.ex(it.exId), t = H.exType(e), F = H.typeFields(t);
    const p = prevFor(H.lastSetsFor(it.exId, s.id), it.sets, j);
    [F.a, F.b].forEach(f => {
      if (x[f] !== '' && x[f] != null) return;
      let v = x[TKEY[f]] || (p && p[f]) || '';
      if (f === 'reps') v = String(v).split('-').pop();
      if (v !== '' && v !== '0') x[f] = String(v);
    });
    if (!H.setFilled(x, t)) return false;
    x.done = true;
    x.at = Date.now();
    recomputePRs(s, it.exId);
    UI.haptic('light');
    UI.sound(x.pr && mode() === 'live' ? 'pr' : 'tick');
    if (x.pr && mode() === 'live') {
      UI.haptic('success');
      UI.toast(`🏆 New PR · ${e.name} — ${x.pr.join(', ')}`, { duration: 3500 });
    }
    if (mode() === 'live') maybeRest(s, i, j);
    return true;
  }
  Views.session.completeSet = completeSet;

  /** Next set that isn't done yet: {i, j} or null. */
  Views.session.nextSet = s => {
    for (let i = 0; i < s.items.length; i++) for (let j = 0; j < s.items[i].sets.length; j++) if (!s.items[i].sets[j].done) return { i, j };
    return null;
  };

  App.on({
    'set-copy-prev': el => {
      const s = cur();
      const it = s.items[+el.dataset.i];
      const p = prevFor(H.lastSetsFor(it.exId, s.id), it.sets, +el.dataset.j);
      if (!p) return;
      const x = it.sets[+el.dataset.j];
      ['weight', 'reps', 'time', 'dist'].forEach(f => { if (p[f] != null) x[f] = p[f]; });
      ItemOps.ctx.sess.save(); App.refresh();
    },
    'set-done': el => {
      const s = cur();
      const i = +el.dataset.i, j = +el.dataset.j;
      const it = s.items[i];
      const x = it.sets[j];
      if (!x.done) {
        if (!completeSet(s, i, j)) {
          const F = H.typeFields(H.exType(H.ex(it.exId)));
          UI.toast(`Enter ${F.bLabel.toLowerCase()} first`);
          const row = el.closest('.set-row');
          const inp = row && row.querySelector(`[data-f=${F.b}]`);
          if (inp) inp.focus();
          return;
        }
      } else {
        x.done = false;
        recomputePRs(s, it.exId);
      }
      ItemOps.ctx.sess.save();
      App.refresh();
      document.dispatchEvent(new CustomEvent('session-changed'));
    },
    'warmups': el => {
      const s = cur();
      const it = s.items[+el.dataset.i];
      const e = H.ex(it.exId);
      const first = it.sets.find(x => x.type !== 'W') || {};
      const work = H.num(first.weight || first.tw);
      const inc = H.num(Store.data.settings.increment) || (Store.data.settings.unit === 'lb' ? 5 : 2.5);
      const round = v => Math.round(v / inc) * inc;
      it.sets = it.sets.filter(x => x.type !== 'W' || x.done);
      const ws = [];
      if (!work) ws.push(blankSet('W', { reps: '10' }));
      else {
        const bar = isBarbell(e) ? UI.barWeight() : 0;
        if (bar && work > bar * 1.5) ws.push(blankSet('W', { weight: String(bar), reps: '10' }));
        [[0.4, 8], [0.6, 5], [0.8, 3]].forEach(([pct, reps]) => {
          const w = round(work * pct);
          if (w > (bar || 0) && w < work && !ws.some(x => x.tw === String(w))) ws.push(blankSet('W', { weight: String(w), reps: String(reps) }));
        });
      }
      it.sets = ws.concat(it.sets);
      ItemOps.ctx.sess.save(); App.refresh();
      UI.toast(work ? `Added ${ws.length} warm-up set${ws.length === 1 ? '' : 's'} up to ${H.fmtNum(work, 2)} ${Store.data.settings.unit}` : 'Added a warm-up set — enter your working weight for smart warm-ups');
    },
    'plates-item': el => {
      const s = cur();
      const it = s.items[+el.dataset.i];
      const x = it.sets.find(y => !y.done && y.type !== 'W') || it.sets[0];
      UI.plateModal(x ? (x.weight || x.tw) : '', v => {
        if (x) { x.weight = v; ItemOps.ctx.sess.save(); App.refresh(); }
      });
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
      document.dispatchEvent(new CustomEvent('workout-finished', { detail: done }));
      App.go('summary/' + done.id);
    },
    'sess-discard': async () => {
      if (await UI.confirm('Discard this workout? Logged sets will be lost.', { ok: 'Discard', danger: true })) discard();
    },
    'edit-save': () => {
      editing.items = editing.items.map(it => ({ ...it, sets: it.sets.filter(x => x.done) })).filter(it => it.sets.length);
      ItemOps.normalize(editing.items);
      const i = Store.data.sessions.findIndex(x => x.id === editing.id);
      if (i < 0) { editing = null; UI.toast('This workout was deleted, so the changes could not be saved'); App.go('history'); return; }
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
    document.dispatchEvent(new CustomEvent('session-changed'));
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

  /* ---------- swipe a set row left to delete (with undo) ---------- */
  function bindSwipe() {
    document.querySelectorAll('.live-sets .set-row:not(.set-head)').forEach(row => {
      let x0 = null, y0 = 0, dx = 0, active = false;
      row.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse') return; // touch only
        x0 = e.clientX; y0 = e.clientY; dx = 0; active = false;
      });
      row.addEventListener('pointermove', e => {
        if (x0 == null) return;
        const mx = e.clientX - x0, my = e.clientY - y0;
        if (!active && Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.5) { active = true; row.classList.add('swiping'); }
        if (!active) return;
        dx = Math.min(0, mx);
        row.style.transform = `translateX(${dx}px)`;
        row.classList.toggle('swipe-armed', dx < -90);
      });
      const end = () => {
        if (x0 == null) return;
        x0 = null;
        row.classList.remove('swiping');
        if (active && dx < -90) { deleteSet(+row.dataset.i, +row.dataset.j); return; }
        row.style.transform = '';
        row.classList.remove('swipe-armed');
      };
      row.addEventListener('pointerup', end);
      row.addEventListener('pointercancel', end);
    });
  }
  function deleteSet(i, j) {
    const s = cur();
    const it = s.items[i];
    const [removed] = it.sets.splice(j, 1);
    recomputePRs(s, it.exId);
    ItemOps.ctx.sess.save(); App.refresh();
    UI.haptic('light');
    UI.toast('Set deleted', {
      action: 'Undo',
      onAction: () => { const c = cur(); if (!c || !c.items[i]) return; c.items[i].sets.splice(j, 0, removed); recomputePRs(c, c.items[i].exId); ItemOps.ctx.sess.save(); App.refresh(); },
    });
  }

  /* ---------- keyboard bar: ± steppers, plates, next, done ---------- */
  const bar = document.createElement('div');
  bar.id = 'keybar';
  bar.className = 'glass';
  bar.hidden = true;
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(bar));
  let focused = null;
  const stepFor = f => (f === 'weight' ? H.num(Store.data.settings.increment) || (Store.data.settings.unit === 'lb' ? 5 : 2.5) : f === 'reps' ? 1 : f === 'time' ? 5 : 0.5);
  function placeBar() {
    const vv = window.visualViewport;
    const off = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    bar.style.bottom = off + 'px';
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', placeBar); visualViewport.addEventListener('scroll', placeBar); }
  document.addEventListener('focusin', e => {
    const inp = e.target.closest && e.target.closest('[data-in=sess-set]');
    if (!inp) return;
    focused = inp;
    const s = cur(); if (!s) return;
    const it = s.items[+inp.dataset.i];
    const f = inp.dataset.f, ex = H.ex(it.exId);
    const st = stepFor(f);
    const lbl = f === 'time' ? `${st}s` : H.fmtNum(st, 2);
    bar.innerHTML = `<div class="kb-inner">
      <span class="kb-label">${esc(ex.name)} · Set ${ItemOps.setLabels(it.sets)[+inp.dataset.j]}</span>
      <button data-kb="-1">−${lbl}</button><button data-kb="1">+${lbl}</button>
      ${f === 'weight' && isBarbell(ex) ? `<button data-kb="plates" aria-label="Plate calculator">${icon('plates')}</button>` : ''}
      <button data-kb="next">Next</button>
      <button data-kb="done" class="kb-done" aria-label="Complete set">${icon('check')}</button>
    </div>`;
    bar.hidden = false;
    document.body.classList.add('kb-open');
    placeBar();
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      if (document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-in=sess-set]')) return;
      bar.hidden = true; focused = null;
      document.body.classList.remove('kb-open');
    }, 120);
  });
  // pointerdown + preventDefault keeps the input focused (keyboard stays open)
  bar.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-kb]');
    if (!b || !focused) return;
    e.preventDefault();
    const inp = focused, k = b.dataset.kb;
    if (k === '-1' || k === '1') {
      const f = inp.dataset.f, st = stepFor(f);
      let v;
      if (f === 'time') v = H.fmtClock(Math.max(0, (H.parseTime(inp.value || inp.placeholder) || 0) + st * +k));
      else v = String(Math.max(0, Math.round(((H.num(inp.value || inp.placeholder) || 0) + st * +k) * 100) / 100));
      inp.value = v;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      UI.haptic('light');
    } else if (k === 'next') {
      const all = [...document.querySelectorAll('[data-in=sess-set]')];
      const n = all[all.indexOf(inp) + 1];
      if (n) { n.focus(); n.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else inp.blur();
    } else if (k === 'plates') {
      const x = cur().items[+inp.dataset.i].sets[+inp.dataset.j];
      inp.blur();
      UI.plateModal(inp.value || inp.placeholder, v => { x.weight = v; ItemOps.ctx.sess.save(); App.refresh(); });
    } else if (k === 'done') {
      const btn = document.querySelector(`[data-act=set-done][data-i="${inp.dataset.i}"][data-j="${inp.dataset.j}"]`);
      inp.blur();
      if (btn && !btn.classList.contains('on')) btn.click();
    }
  });

  // Leaving the edit page with unsaved changes asks first; "keep editing" goes back to it with the changes intact.
  window.addEventListener('hashchange', async () => {
    if (!editing) return;
    const back = `#/history/${editing.id}/edit`;
    if (location.hash === back) return;
    if (JSON.stringify(editing) === editingFrom) { editing = null; return; }
    const pending = editing;
    const discard = await UI.confirm('You changed this workout but haven’t saved. Discard the changes?', { ok: 'Discard changes', danger: true, title: 'Unsaved changes' });
    if (discard) { if (editing === pending) editing = null; return; }
    editing = pending;
    location.hash = back;
  });
})();
