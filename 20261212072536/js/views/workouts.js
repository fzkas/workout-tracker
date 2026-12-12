window.Views = window.Views || {};
(function () {
  const { esc } = H;
  const icon = UI.icon;

  /* ------------------------------------------------------------------
   * Shared item operations (used by template editor and live session)
   * ------------------------------------------------------------------ */
  const SET_TYPES = { N: 'Normal', W: 'Warm-up', D: 'Drop set', F: 'To failure' };
  const NEXT_TYPE = { N: 'W', W: 'D', D: 'F', F: 'N' };
  const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

  const ItemOps = {
    ctx: {}, // name -> { get(): {items}, save(), makeItem(exId), makeSet(item, type) }
    SET_TYPES, REST_OPTIONS,
    /** Superset info per item index: {letter, pos, size} or null */
    info(items) {
      const out = items.map(() => null);
      let letter = 0, i = 0;
      while (i < items.length) {
        const g = items[i].group;
        let j = i;
        while (g && j + 1 < items.length && items[j + 1].group === g) j++;
        if (g && j > i) {
          const L = String.fromCharCode(65 + (letter++ % 26));
          for (let k = i; k <= j; k++) out[k] = { letter: L, pos: k - i + 1, size: j - i + 1, last: k === j };
        }
        i = j + 1;
      }
      return out;
    },
    normalize(items) {
      items.forEach((it, i) => {
        if (!it.group) return;
        const prev = items[i - 1], next = items[i + 1];
        if (!(prev && prev.group === it.group) && !(next && next.group === it.group)) it.group = null;
      });
    },
    /** Set label: numbered working sets, W / D / F markers */
    setLabels(sets) {
      let n = 0;
      return sets.map(s => (s.type === 'W' ? 'W' : s.type === 'D' ? 'D' : String(++n)));
    },
    restLabel: s => (s ? (s < 60 ? `${s}s` : H.fmtDur(s)) : 'Off'),
    itemHeader(ctxName, it, i, info, n, extra = '') {
      const e = H.ex(it.exId);
      return `<div class="item-head" data-reorder="${ctxName}" data-i="${i}">
        <div class="item-title">
          ${info ? `<span class="ss-badge" title="Superset ${info.letter}">${info.letter}${info.pos}</span>` : ''}
          <button type="button" class="thumb-btn" data-act="ex-info" data-id="${esc(it.exId)}" aria-label="About ${esc(e.name)}">${Charts.exerciseThumb(e)}</button>
          <div class="min0"><div class="name-line"><a class="item-name" href="#/exercises/${encodeURIComponent(it.exId)}">${esc(e.name)}</a>${UI.infoBtn(it.exId, e.name)}</div>${ctxName === 'sess' ? '' : `<div class="tags">${UI.muscleTags(e)}</div>`}</div>
        </div>
        <div class="item-tools">
          ${extra}
          <button class="icon-btn danger" data-act="item-remove" data-ctx="${ctxName}" data-i="${i}" aria-label="Remove exercise" data-tip="Remove exercise">${icon('trash')}</button>
        </div>
      </div>`;
    },
    itemOptions(ctxName, it, i, info, n) {
      const linkBtn = i < n - 1
        ? (info && !info.last
          ? `<button class="chip on" data-act="item-unlink" data-ctx="${ctxName}" data-i="${i}">${icon('link')} Superset with next · unlink</button>`
          : `<button class="chip" data-act="item-link" data-ctx="${ctxName}" data-i="${i}">${icon('link')} Superset with next</button>`)
        : (info ? `<button class="chip on" data-act="item-unlink" data-ctx="${ctxName}" data-i="${i}">${icon('link')} Leave superset</button>` : '');
      return `<div class="item-opts">
        <label class="mini-field">${icon('timer')} Rest
          <select data-ch="item-rest" data-ctx="${ctxName}" data-i="${i}">${REST_OPTIONS.map(s => `<option value="${s}" ${+it.rest === s ? 'selected' : ''}>${ItemOps.restLabel(s)}</option>`).join('')}</select>
        </label>
        ${linkBtn}
        <input class="note-input" placeholder="Notes (seat height, grip, cues…)" value="${esc(it.note || '')}" data-in="item-note" data-ctx="${ctxName}" data-i="${i}">
      </div>`;
    },
  };
  window.ItemOps = ItemOps;

  function op(el, fn, rerender = true) {
    const c = ItemOps.ctx[el.dataset.ctx];
    const o = c.get();
    if (!o) return;
    fn(o.items, +el.dataset.i, +el.dataset.j, c);
    ItemOps.normalize(o.items);
    c.save();
    if (rerender) App.refresh();
  }

  App.on({
    'item-remove': async el => {
      const o = ItemOps.ctx[el.dataset.ctx].get();
      const it = o.items[+el.dataset.i];
      if (it.sets.some(s => s.done) && !(await UI.confirm(`Remove ${H.ex(it.exId).name} and its logged sets?`, { ok: 'Remove', danger: true }))) return;
      op(el, (items, i) => items.splice(i, 1));
    },
    'item-link': el => op(el, (items, i) => {
      const a = items[i], b = items[i + 1];
      if (!b) return;
      const g = a.group || H.uid();
      const old = b.group;
      a.group = g;
      items.forEach(x => { if (old && x.group === old) x.group = g; });
      b.group = g;
    }),
    'item-unlink': el => op(el, (items, i) => {
      const it = items[i];
      const g = it.group;
      // split the superset after this item
      let k = i + 1;
      const ng = H.uid();
      while (items[k] && items[k].group === g) { items[k].group = ng; k++; }
      if (i === 0 || items[i - 1].group !== g) it.group = null; // first in group: remove it
      else if (k === i + 1) it.group = null; // last in group: leave
    }),
    'items-add': async el => {
      const c = ItemOps.ctx[el.dataset.ctx];
      const ids = await UI.pickExercises();
      if (!ids.length) return;
      const o = c.get();
      ids.forEach(id => o.items.push(c.makeItem(id)));
      c.save();
      App.refresh();
      setTimeout(() => { const cards = document.querySelectorAll('.item-card'); cards[cards.length - ids.length] && cards[cards.length - ids.length].scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
    },
    'item-replace': async el => {
      const c = ItemOps.ctx[el.dataset.ctx];
      const ids = await UI.pickExercises({ multi: false, title: 'Replace exercise' });
      if (!ids.length) return;
      op(el, (items, i) => { items[i].exId = ids[0]; });
    },
    'set-add': el => op(el, (items, i, j, c) => {
      const it = items[i];
      it.sets.push(c.makeSet(it, el.dataset.type || 'N'));
    }),
    'set-remove': el => ItemOps.removeSet(el.dataset.ctx, +el.dataset.i, +el.dataset.j),
    'set-type': el => op(el, (items, i, j) => { const s = items[i].sets[j]; s.type = NEXT_TYPE[s.type] || 'N'; }),
  });
  App.onChange({
    'item-rest': el => op(el, (items, i) => { items[i].rest = +el.value; }, false),
    'set-type-select': el => op(el, (items, i, j) => { items[i].sets[+el.dataset.j].type = el.value; }),
  });
  App.onInput({
    'item-note': el => op(el, (items, i) => { items[i].note = el.value; }, false),
  });

  /** Remove set j of item i, with an Undo toast. ctx.afterSets(o, item) runs after either (session: recompute PRs). */
  ItemOps.removeSet = (ctxName, i, j) => {
    const c = ItemOps.ctx[ctxName], o = c.get();
    const it = o && o.items[i];
    if (!it || !it.sets[j]) return;
    const [removed] = it.sets.splice(j, 1);
    const changed = () => { if (c.afterSets) c.afterSets(c.get(), it); c.save(); App.refresh(); };
    changed();
    UI.haptic('light');
    UI.toast('Set deleted', {
      action: 'Undo',
      onAction: () => { const now = c.get(); if (!now || !now.items.includes(it)) return; it.sets.splice(Math.min(j, it.sets.length), 0, removed); changed(); },
    });
  };
  /** Put the items in a new order: `order` lists the old indexes, e.g. [2, 0, 1]. Superset links that no
   *  longer touch are dropped. */
  ItemOps.applyOrder = (ctxName, order) => {
    const c = ItemOps.ctx[ctxName], o = c.get();
    if (!o || order.length !== o.items.length || order.every((v, n) => v === n)) return;
    o.items = order.map(k => o.items[k]);
    ItemOps.normalize(o.items);
    c.save();
    App.refresh();
  };

  /* ---------- swipe a set row left to delete ----------
   * The row follows the finger, a red "Delete" panel trails it; past the threshold (or on a quick flick)
   * it slides out, its height folds away, then the set is removed (with Undo). Otherwise it springs back. */
  /** Eat the click that the end of a gesture would produce (a drag that started on a link or button).
   *  `untilUp`: the finger is still down, so wait for it to lift first. */
  function swallowClick(untilUp) {
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); };
    const stop = () => setTimeout(() => window.removeEventListener('click', eat, true), 50);
    window.addEventListener('click', eat, { capture: true, once: true });
    if (untilUp) window.addEventListener('pointerup', stop, { capture: true, once: true }); else stop();
  }
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let swipe = null;
  document.addEventListener('pointerdown', e => {
    const row = e.target.closest && e.target.closest('.sets .set-row:not(.set-head)');
    if (!row || swipe || e.button > 0) return;
    if (e.pointerType === 'mouse' && e.target.closest('input, select, button')) return; // mouse: keep text selection
    const card = row.closest('.item-card'), head = card && card.querySelector('[data-reorder]');
    if (!head) return;
    swipe = { row, ctx: head.dataset.reorder, i: +head.dataset.i, j: [...row.parentNode.querySelectorAll('.set-row:not(.set-head)')].indexOf(row),
      id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, active: false, armed: false, w: row.offsetWidth || 320, trail: [] };
  });
  window.addEventListener('pointermove', e => {
    const s = swipe;
    if (!s || e.pointerId !== s.id) return;
    const mx = e.clientX - s.x0, my = e.clientY - s.y0;
    if (!s.active) {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) { swipe = null; return; } // a scroll
      if (mx > -10 || Math.abs(mx) < Math.abs(my) * 1.2) return;
      s.active = true;
      s.row.classList.add('swiping');
      try { s.row.setPointerCapture(e.pointerId); } catch (err) {}
      if (document.activeElement && s.row.contains(document.activeElement)) document.activeElement.blur();
    }
    const limit = Math.min(140, s.w * 0.4);
    s.dx = mx < 0 ? mx : mx * 0.15; // resists to the right
    s.trail.push([e.timeStamp, s.dx]); if (s.trail.length > 6) s.trail.shift();
    s.row.style.transform = `translateX(${s.dx}px)`;
    s.row.style.setProperty('--swipe', Math.min(1, -s.dx / limit).toFixed(3));
    const armed = -s.dx > limit;
    if (armed !== s.armed) { s.armed = armed; s.row.classList.toggle('swipe-armed', armed); if (armed) UI.haptic('light'); }
  });
  const endSwipe = e => {
    const s = swipe;
    if (!s || e.pointerId !== s.id) return;
    swipe = null;
    if (!s.active) return;
    swallowClick(); // it may have started on an input or button
    const [t0, d0] = s.trail[0] || [0, 0], [t1, d1] = s.trail[s.trail.length - 1] || [0, 0];
    const v = t1 > t0 ? (d1 - d0) / (t1 - t0) : 0; // px per ms
    const go = e.type === 'pointerup' && (s.armed || (v < -0.5 && s.dx < -40));
    const row = s.row;
    row.classList.remove('swiping');
    if (!go) {
      row.style.transform = ''; row.style.removeProperty('--swipe'); row.classList.remove('swipe-armed');
      return;
    }
    const done = () => ItemOps.removeSet(s.ctx, s.i, s.j);
    if (reduceMotion()) { done(); return; }
    row.classList.add('swipe-out');
    row.style.setProperty('--swipe', '1');
    row.style.height = row.offsetHeight + 'px';
    row.style.transform = 'translateX(-110%)';
    setTimeout(() => { row.classList.add('fold'); row.style.height = '0px'; }, 160);
    setTimeout(done, 340);
  };
  window.addEventListener('pointerup', endSwipe);
  window.addEventListener('pointercancel', endSwipe);

  /* ---------- hold an exercise to reorder ----------
   * Holding an exercise's header opens a compact list of just the names, with the held one already lifted
   * under the finger: drag it to its place and let go. Without dragging, the list stays open: drag any
   * row (or focus one and use Alt+↑/↓), then Done. */
  const HOLD_MS = 420;
  let hold = null, drag = null, sheet = null;
  document.addEventListener('pointerdown', e => {
    const head = e.target.closest && e.target.closest('[data-reorder]');
    if (!head || sheet || e.button > 0 || e.target.closest('.item-tools, input, select, textarea')) return;
    const c = ItemOps.ctx[head.dataset.reorder], o = c && c.get();
    if (!o || o.items.length < 2) return;
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, ctx: head.dataset.reorder, i: +head.dataset.i };
    hold.timer = setTimeout(() => { const h = hold; hold = null; swallowClick(true); openSheet(h.ctx, h.i, h.id, h.y); }, HOLD_MS);
  });
  const cancelHold = () => { if (hold) { clearTimeout(hold.timer); hold = null; } };
  window.addEventListener('pointermove', e => { if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 8) cancelHold(); });
  window.addEventListener('pointerup', cancelHold);
  window.addEventListener('pointercancel', cancelHold);
  window.addEventListener('scroll', cancelHold, true);
  // no long-press menu or text selection while a hold or drag is going on
  document.addEventListener('contextmenu', e => { if (hold || drag || (e.target.closest && e.target.closest('[data-reorder]'))) e.preventDefault(); });
  document.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });

  function openSheet(ctxName, from, pointerId, y) {
    const o = ItemOps.ctx[ctxName].get();
    const info = ItemOps.info(o.items);
    const wrap = document.createElement('div');
    wrap.className = 'reorder-wrap';
    wrap.innerHTML = `<div class="reorder glass thick" role="dialog" aria-label="Reorder exercises">
        <div class="reorder-head"><b>Drag to reorder</b><button class="btn sm primary" data-reorder-done>Done</button></div>
        <ol class="reorder-list">${o.items.map((it, i) => `<li class="reorder-row" tabindex="0" data-k="${i}">
          ${info[i] ? `<span class="ss-badge sm">${info[i].letter}${info[i].pos}</span>` : `<span class="reorder-n">${i + 1}</span>`}
          <span class="reorder-name">${esc(H.ex(it.exId).name)}</span><span class="reorder-grip" aria-hidden="true">${icon('grip')}</span></li>`).join('')}</ol>
      </div>`;
    document.body.appendChild(wrap);
    sheet = { wrap, ctx: ctxName, order: o.items.map((_, i) => i) };
    requestAnimationFrame(() => wrap.classList.add('open'));
    UI.haptic('light');
    wrap.querySelector('[data-reorder-done]').onclick = closeSheet;
    wrap.addEventListener('pointerdown', e => {
      if (e.target === wrap) { closeSheet(); return; }
      const row = e.target.closest('.reorder-row');
      if (row && e.button <= 0) { e.preventDefault(); startDrag(row, e.pointerId, e.clientY); }
    });
    wrap.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeSheet(); return; }
      const row = e.target.closest('.reorder-row');
      if (!row || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const rows = [...wrap.querySelectorAll('.reorder-row')], k = rows.indexOf(row), to = k + (e.key === 'ArrowUp' ? -1 : 1);
      if (to < 0 || to >= rows.length) return;
      sheet.order.splice(to, 0, sheet.order.splice(k, 1)[0]);
      row.parentNode.insertBefore(row, e.key === 'ArrowUp' ? rows[to] : rows[to].nextSibling);
      row.focus();
    });
    // the finger that opened the list is still down: lift its row straight away
    const row = wrap.querySelectorAll('.reorder-row')[from];
    if (row) startDrag(row, pointerId, y, true);
  }

  function startDrag(row, pointerId, y, fromHold) {
    const list = row.parentNode, rows = [...list.children];
    const r0 = rows[0].getBoundingClientRect(), r1 = rows[1] ? rows[1].getBoundingClientRect() : r0;
    const stride = (r1.top - r0.top) || r0.height + 6;
    const k = rows.indexOf(row), rr = row.getBoundingClientRect();
    // when lifted by the hold, the row jumps to the finger; when grabbed in the list, it keeps its offset
    const grab = fromHold ? rr.height / 2 : y - rr.top;
    drag = { fromHold, row, rows, k, to: k, stride, pointerId, y, top: rr.top, grab, list, raf: 0 };
    row.classList.add('lifted');
    list.classList.add('dragging');
    const place = () => {
      const d = drag;
      if (!d) return;
      const listBox = d.list.getBoundingClientRect();
      // keep the list scrolling while the finger is near its top or bottom edge
      const edge = 44;
      if (d.y < listBox.top + edge) d.list.scrollTop -= Math.ceil((listBox.top + edge - d.y) / 6);
      else if (d.y > listBox.bottom - edge) d.list.scrollTop += Math.ceil((d.y - listBox.bottom + edge) / 6);
      const scrolled = d.list.scrollTop - (d.scroll0 == null ? (d.scroll0 = d.list.scrollTop) : d.scroll0);
      const offset = d.y - d.grab - d.top + scrolled;
      d.row.style.transform = `translateY(${offset}px) scale(1.03)`;
      d.to = Math.max(0, Math.min(d.rows.length - 1, d.k + Math.round(offset / d.stride)));
      d.rows.forEach((r, n) => {
        if (r === d.row) return;
        const shift = d.k < d.to && n > d.k && n <= d.to ? -d.stride : d.k > d.to && n >= d.to && n < d.k ? d.stride : 0;
        r.style.transform = shift ? `translateY(${shift}px)` : '';
      });
      d.raf = requestAnimationFrame(place);
    };
    drag.raf = requestAnimationFrame(place);
  }
  window.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.pointerId) drag.y = e.clientY; });
  const endDrag = e => {
    const d = drag;
    if (!d || e.pointerId !== d.pointerId) return;
    drag = null;
    cancelAnimationFrame(d.raf);
    d.list.classList.remove('dragging');
    d.row.classList.remove('lifted');
    d.rows.forEach(r => { r.style.transform = ''; });
    if (d.to !== d.k) {
      sheet.order.splice(d.to, 0, sheet.order.splice(d.k, 1)[0]);
      d.list.insertBefore(d.row, d.to > d.k ? d.rows[d.to].nextSibling : d.rows[d.to]);
      UI.haptic('light');
      // let go after dragging the held exercise: done in one move
      if (d.fromHold && e.type === 'pointerup') { closeSheet(); return; }
    }
    d.row.focus({ preventScroll: true });
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  /** Apply the new order and close the list. */
  function closeSheet() {
    if (!sheet) return;
    const { wrap, ctx, order } = sheet;
    sheet = null;
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), 220);
    ItemOps.applyOrder(ctx, order);
  }

  /* ------------------------------------------------------------------
   * Workout templates list
   * ------------------------------------------------------------------ */
  function templateCard(w, lastDone) {
    const groups = new Set();
    w.items.forEach(it => H.ex(it.exId).primary.forEach(m => groups.add(ExerciseDB.MUSCLE_GROUP[m])));
    const info = ItemOps.info(w.items);
    return `<div class="card tpl-card">
      <div class="card-head"><h2>${esc(w.name)}</h2>
        <div class="row gap-s">
          <button class="icon-btn" data-act="tpl-dup" data-id="${w.id}" aria-label="Duplicate" data-tip="Duplicate">${icon('copy')}</button>
          <button class="icon-btn danger" data-act="tpl-del" data-id="${w.id}" aria-label="Delete" data-tip="Delete">${icon('trash')}</button>
        </div>
      </div>
      <div class="tags mb">${[...groups].map(g => `<span class="tag"><i class="swatch" style="background:${Charts.groupColor(g)}"></i>${g}</span>`).join('')}</div>
      <ol class="tpl-ex">${w.items.slice(0, 7).map((it, i) => `<li>${info[i] ? `<span class="ss-badge sm">${info[i].letter}${info[i].pos}</span>` : ''}<span>${it.sets.length} × ${esc(H.ex(it.exId).name)}</span></li>`).join('')}${w.items.length > 7 ? `<li class="muted">+${w.items.length - 7} more</li>` : ''}</ol>
      ${w.notes ? `<p class="muted small">${esc(w.notes)}</p>` : ''}
      <div class="row gap-s mt-auto">
        <button class="btn primary" data-act="start-workout" data-id="${w.id}">${icon('play')} Start</button>
        <a class="btn ghost" href="#/workouts/${w.id}">${icon('edit')} Edit</a>
        <span class="muted small push">${lastDone ? 'Last: ' + H.fmtDate(lastDone.start, { month: 'short', day: 'numeric' }) : 'Never done'}</span>
      </div>
    </div>`;
  }

  Views.workouts = {
    title: p => (p[0] ? 'Edit workout' : 'Workouts'),
    render(p) {
      if (p[0]) return editor.render(p[0]);
      const ws = Store.data.workouts;
      const latest = new Map();
      if (ws.length) for (const session of Store.data.sessions) {
        const id = session.workoutId, prev = latest.get(id);
        if (!prev || session.start > prev.start) latest.set(id, session);
      }
      return `<header class="page-head">
          <div><h1>Workouts</h1><p class="muted">Your saved routines. Create as many as you like.</p></div>
          <div class="row gap-s"><button class="btn ghost" data-act="start-empty">${icon('play')} Empty workout</button><a class="btn primary" href="#/workouts/new">${icon('plus')} New workout</a></div>
        </header>
        ${ws.length ? `<div class="card-grid">${ws.map(w => templateCard(w, latest.get(w.id))).join('')}</div>` : `
          <div class="empty card">
            ${icon('dumbbell', 'big')}
            <h2>No workouts yet</h2>
            <p class="muted">Build a routine from 380+ exercises — set targets, drop sets, supersets and rest times.</p>
            <a class="btn primary" href="#/workouts/new">${icon('plus')} Create workout</a>
          </div>`}`;
    },
  };

  /* ------------------------------------------------------------------
   * Template editor
   * ------------------------------------------------------------------ */
  let draft = null, draftId = null, dirty = false;
  const editor = {
    render(id) {
      if (draftId !== id || !draft) {
        const existing = Store.data.workouts.find(w => w.id === id);
        draft = existing ? H.clone(existing) : { id: H.uid(), name: '', notes: '', items: [], created: Date.now() };
        draftId = id; dirty = false;
      }
      const info = ItemOps.info(draft.items);
      const n = draft.items.length;
      return `<header class="page-head">
          <div><a class="link back" href="#/workouts">${icon('chevL')} Workouts</a><h1>${id === 'new' ? 'New workout' : 'Edit workout'}</h1></div>
          <div class="row gap-s"><button class="btn ghost" data-act="tpl-cancel">Cancel</button><button class="btn primary" data-act="tpl-save">${icon('check')} Save</button></div>
        </header>
        <div class="card stack">
          <label class="field"><span>Workout name</span><input data-in="tpl-name" value="${esc(draft.name)}" placeholder="e.g. Push Day, Upper A, Leg Day" ${draft.name ? '' : 'autofocus'}></label>
          <label class="field"><span>Notes</span><textarea data-in="tpl-notes" rows="2" placeholder="Optional">${esc(draft.notes || '')}</textarea></label>
        </div>
        <div class="items">
          ${draft.items.map((it, i) => tplItem(it, i, info[i], n)).join('')}
        </div>
        ${!n ? `<div class="empty card"><p class="muted">Add exercises to build this workout. Filter by equipment and muscle in the picker.</p></div>` : ''}
        <div class="row gap-s center mt"><button class="btn primary lg" data-act="items-add" data-ctx="tpl">${icon('plus')} Add exercises</button></div>`;
    },
  };

  function tplItem(it, i, info, n) {
    const labels = ItemOps.setLabels(it.sets);
    const F = H.typeFields(H.exType(H.ex(it.exId)));
    const phB = F.b === 'reps' ? '8-12' : '0:30';
    return `<div class="card item-card ${info ? 'in-ss' : ''} ${info && info.pos === 1 ? 'ss-first' : ''} ${info && info.last ? 'ss-last' : ''}">
      ${ItemOps.itemHeader('tpl', it, i, info, n, `<button class="icon-btn" data-act="item-replace" data-ctx="tpl" data-i="${i}" aria-label="Replace" data-tip="Replace exercise">${icon('edit')}</button>`)}
      ${ItemOps.itemOptions('tpl', it, i, info, n)}
      <div class="sets tpl-sets">
        <div class="set-row set-head"><span>Set</span><span>Type</span><span>${F.aLabel}</span><span>${F.bLabel}</span><span></span></div>
        ${it.sets.map((s, j) => `<div class="set-row t-${s.type}">
          <span><button class="set-badge t-${s.type}" data-act="set-type" data-ctx="tpl" data-i="${i}" data-j="${j}" data-tip="Tap to change type">${labels[j]}</button></span>
          <span><select data-ch="set-type-select" data-ctx="tpl" data-i="${i}" data-j="${j}" aria-label="Set type">${Object.entries(SET_TYPES).map(([k, v]) => `<option value="${k}" ${s.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select></span>
          <span><input inputmode="decimal" placeholder="–" value="${esc(s[F.a] || '')}" data-in="tpl-set" data-f="${F.a}" data-i="${i}" data-j="${j}" aria-label="Target ${F.aLabel}"></span>
          <span><input inputmode="text" placeholder="${phB}" value="${esc(s[F.b] || '')}" data-in="tpl-set" data-f="${F.b}" data-i="${i}" data-j="${j}" aria-label="Target ${F.bLabel}"></span>
          <span><button class="icon-btn sm" data-act="set-remove" data-ctx="tpl" data-i="${i}" data-j="${j}" aria-label="Remove set">${icon('x')}</button></span>
        </div>`).join('')}
      </div>
      <div class="row gap-s">
        <button class="btn sm ghost" data-act="set-add" data-ctx="tpl" data-i="${i}">${icon('plus')} Add set</button>
        <button class="btn sm ghost" data-act="set-add" data-type="D" data-ctx="tpl" data-i="${i}">${icon('plus')} Drop set</button>
        <button class="btn sm ghost" data-act="set-add" data-type="W" data-ctx="tpl" data-i="${i}">${icon('plus')} Warm-up</button>
      </div>
    </div>`;
  }

  ItemOps.ctx.tpl = {
    get: () => draft,
    save: () => { dirty = true; },
    makeItem: exId => {
      const t = H.exType(H.ex(exId));
      const set = t === 'dur' ? { type: 'N', time: '0:30', weight: '', rir: '' } : t === 'dist' ? { type: 'N', dist: '', time: '', rir: '' } : { type: 'N', reps: '8-12', weight: '', rir: '2' };
      return { uid: H.uid(), exId, group: null, rest: Store.data.settings.defaultRest, note: '', sets: [0, 1, 2].slice(0, t === 'dist' ? 1 : 3).map(() => ({ ...set })) };
    },
    makeSet: (it, type) => {
      const last = it.sets.filter(s => s.type !== 'W').slice(-1)[0];
      if (type === 'D') return { type: 'D', reps: last ? last.reps : '', weight: '', rir: '0' };
      if (type === 'W') return { type: 'W', reps: '10', weight: '', rir: '' };
      return last ? { ...last, type } : { type, reps: '8-12', weight: '', rir: '2' };
    },
  };

  App.onInput({
    'tpl-name': el => { draft.name = el.value; dirty = true; },
    'tpl-notes': el => { draft.notes = el.value; dirty = true; },
    'tpl-set': el => { draft.items[+el.dataset.i].sets[+el.dataset.j][el.dataset.f] = el.value; dirty = true; },
  });

  App.on({
    'tpl-save': () => {
      if (!draft.name.trim()) draft.name = 'Workout ' + (Store.data.workouts.length + 1);
      const i = Store.data.workouts.findIndex(w => w.id === draft.id);
      if (i >= 0) Store.data.workouts[i] = draft; else Store.data.workouts.push(draft);
      Store.save();
      UI.toast('Workout saved');
      draft = null; draftId = null; dirty = false;
      App.go('workouts');
    },
    'tpl-cancel': async () => {
      if (dirty && !(await UI.confirm('Discard unsaved changes?', { ok: 'Discard', danger: true }))) return;
      draft = null; draftId = null; dirty = false;
      App.go('workouts');
    },
    'tpl-dup': el => {
      const w = Store.data.workouts.find(x => x.id === el.dataset.id);
      const c = H.clone(w);
      c.id = H.uid(); c.name = w.name + ' (copy)'; c.created = Date.now();
      Store.data.workouts.push(c);
      Store.save(); App.refresh(); UI.toast('Duplicated');
    },
    'tpl-del': async el => {
      const w = Store.data.workouts.find(x => x.id === el.dataset.id);
      if (!(await UI.confirm(`Delete “${w.name}”? Your logged history is kept.`, { ok: 'Delete', danger: true }))) return;
      DataIO.removeWithUndo('workouts', w.id, `“${w.name}” deleted`);
      App.refresh();
    },
  });

  // reset the draft when leaving the editor
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/workouts/')) { draft = null; draftId = null; } });

  Views.workouts.templateCard = templateCard;
})();
