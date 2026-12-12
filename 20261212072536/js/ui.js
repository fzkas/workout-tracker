/* Shared UI: icons, toast, modals, exercise picker, timers. */
(function () {
  const esc = s => H.esc(s);

  const ICONS = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    dumbbell: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    report: '<path d="M7 3h10l4 4v14H3V3z"/><path d="M8 13h8M8 17h5M8 9h3"/>',
    ruler: '<path d="M3 17L17 3l4 4L7 21z"/><path d="M7 13l2 2M10 10l2 2M13 7l2 2"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    pause: '<path d="M7 4h4v16H7zM13 4h4v16h-4z"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    grip: '<path d="M5 9h14M5 15h14"/>',
    down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 18l6-6-6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-6 6-6 9-1-1-2-2-2-4-2 2-1 6-1 7 0 4 3 7 7 7z"/>',
    more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.8l-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/>',
    plates: '<rect x="3" y="7" width="3" height="10" rx="1"/><rect x="7" y="5" width="3" height="14" rx="1"/><path d="M10 12h11"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
    info: '<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5v.01"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6"/>',
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  /* ---------- toast ---------- */
  let toastT;
  /** Toast message; pass {action: 'Undo', onAction} for a button. */
  function toast(msg, { action, onAction, duration } = {}) {
    const el = document.getElementById('toast');
    el.innerHTML = '';
    el.appendChild(document.createTextNode(msg));
    if (action) {
      const b = document.createElement('button');
      b.className = 'toast-action';
      b.textContent = action;
      b.onclick = () => { el.classList.remove('show'); onAction && onAction(); };
      el.appendChild(b);
    }
    el.classList.toggle('has-action', !!action);
    el.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('show'), duration || (action ? 5000 : 2400));
  }

  /** Short vibration feedback: 'light' (set done), 'success' (PR), 'warn' (timer end). */
  function haptic(kind = 'light') {
    if (Store.data.settings.haptics === false) return;
    const C = window.Capacitor;
    if (C && C.isPluginAvailable && C.isPluginAvailable('Haptics') && window.capacitorExports) {
      const Hp = window.capacitorExports.registerPlugin('Haptics');
      if (kind === 'success') Hp.notification({ type: 'SUCCESS' }).catch(() => {});
      else if (kind === 'warn') Hp.notification({ type: 'WARNING' }).catch(() => {});
      else Hp.impact({ style: 'LIGHT' }).catch(() => {});
      return;
    }
    const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(kind === 'success' ? [30, 60, 30, 60, 60] : kind === 'warn' ? [200, 100, 200] : 15);
  }

  /* ---------- modal ----------
   * Keyboard: focus moves into the dialog and Tab stays inside it; Escape closes, Enter presses the dialog's
   * [data-ok] button (except on buttons, links, selects and text areas); closing gives focus back to what had it. */
  const stack = [];
  let modalSeq = 0;
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const focusables = el => [...el.querySelectorAll(FOCUSABLE)].filter(x => !x.hidden && x.offsetParent !== null);
  const focus = el => { try { el.focus({ preventScroll: true }); } catch (e) {} };
  function modal({ title, body, footer = '', wide = false, onClose, cls = '' }) {
    const root = document.getElementById('modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    const hid = `modal-title-${++modalSeq}`;
    wrap.innerHTML = `<div class="modal glass thick ${wide ? 'wide' : ''} ${cls}" role="dialog" aria-modal="true" aria-labelledby="${hid}" tabindex="-1">
      <header class="modal-head"><h2 id="${hid}">${esc(title)}</h2><button class="icon-btn" data-modal-close aria-label="Close">${icon('x')}</button></header>
      <div class="modal-body">${body}</div>
      ${footer ? `<footer class="modal-foot">${footer}</footer>` : ''}
    </div>`;
    const entry = { wrap, onClose, opener: document.activeElement };
    wrap.addEventListener('click', e => {
      if (e.target === wrap || e.target.closest('[data-modal-close]')) close(entry);
    });
    root.appendChild(wrap);
    stack.push(entry);
    requestAnimationFrame(() => wrap.classList.add('open'));
    // the first field on a desktop; on a phone the dialog itself, so the keyboard doesn't pop up
    const f = wrap.querySelector('[autofocus],[data-focus]');
    focus(f && window.matchMedia('(pointer:fine)').matches ? f : wrap.querySelector('.modal'));
    return { el: wrap.querySelector('.modal'), close: () => close(entry) };
  }
  function close(entry) {
    entry = entry || stack[stack.length - 1];
    if (!entry) return;
    const i = stack.indexOf(entry);
    if (i < 0) return;
    const wasTop = i === stack.length - 1;
    stack.splice(i, 1);
    entry.wrap.remove();
    // give focus back to what had it (if it is still on the page), or to the dialog underneath
    const back = entry.opener && entry.opener.isConnected && entry.opener !== document.body ? entry.opener
      : stack.length ? stack[stack.length - 1].wrap.querySelector('.modal') : null;
    if (wasTop && back) focus(back);
    entry.onClose && entry.onClose();
  }
  function onModalKey(e) {
    const top = stack[stack.length - 1];
    if (!top) return;
    if (e.key === 'Escape') { e.preventDefault(); close(top); return; }
    if (e.key === 'Tab') {
      const list = focusables(top.wrap), a = document.activeElement;
      if (!list.length) { e.preventDefault(); focus(top.wrap.querySelector('.modal')); return; }
      const first = list[0], last = list[list.length - 1], inside = top.wrap.contains(a) && list.includes(a);
      if (e.shiftKey && (!inside || a === first)) { e.preventDefault(); focus(last); }
      else if (!e.shiftKey && (!inside || a === last)) { e.preventDefault(); focus(first); }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      const t = e.target;
      if (t && t.closest && t.closest('button, a[href], select, textarea, [contenteditable]')) return; // they handle Enter themselves
      const ok = top.wrap.querySelector('[data-ok]');
      if (!ok || ok.disabled) return;
      e.preventDefault();
      ok.click();
    }
  }
  document.addEventListener('keydown', onModalKey);

  function confirm(message, { ok = 'Confirm', danger = false, title = 'Are you sure?' } = {}) {
    return new Promise(res => {
      let done = false;
      const m = modal({
        title,
        body: `<p>${esc(message)}</p>`,
        footer: `<button class="btn ghost" data-modal-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
        onClose: () => { if (!done) res(false); },
      });
      m.el.querySelector('[data-ok]').onclick = () => { done = true; m.close(); res(true); };
    });
  }

  function prompt(title, value = '', { label = '', ok = 'Save', placeholder = '' } = {}) {
    return new Promise(res => {
      let done = false;
      const m = modal({
        title,
        body: `<label class="field">${label ? `<span>${esc(label)}</span>` : ''}<input type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus></label>`,
        footer: `<button class="btn ghost" data-modal-close>Cancel</button><button class="btn primary" data-ok>${esc(ok)}</button>`,
        onClose: () => { if (!done) res(null); },
      });
      const inp = m.el.querySelector('input');
      const submit = () => { done = true; const v = inp.value.trim(); m.close(); res(v); };
      m.el.querySelector('[data-ok]').onclick = submit;
      inp.focus();
      inp.select();
    });
  }

  /* ---------- exercise picker ---------- */
  const pickerState = { q: '', eq: new Set(), group: '', fav: false };
  function exerciseFilterBar(state, prefix) {
    const eqs = Object.values(ExerciseDB.EQUIPMENT);
    return `
      <div class="search">${icon('search')}<input type="search" placeholder="Search ${H.allExercises().length} exercises…" value="${esc(state.q)}" data-${prefix}-q ${prefix === 'pk' ? 'data-focus' : ''}></div>
      <div class="filter-row">
        <select data-${prefix}-group aria-label="Muscle">
          <option value="">All muscles</option>
          ${Object.entries(ExerciseDB.GROUPS).map(([g, ms]) => `<optgroup label="${g}"><option value="g:${g}" ${state.group === 'g:' + g ? 'selected' : ''}>All ${g}</option>${ms.map(m => `<option value="${m}" ${state.group === m ? 'selected' : ''}>${ExerciseDB.MUSCLES[m]}</option>`).join('')}</optgroup>`).join('')}
        </select>
        <button class="chip ${state.fav ? 'on' : ''}" data-${prefix}-fav>${icon('star')} Favorites</button>
        ${state.eq.size ? `<button class="chip clear" data-${prefix}-clear>Clear equipment</button>` : ''}
      </div>
      <div class="chips" role="group" aria-label="Equipment">${eqs.map(e => `<button class="chip ${state.eq.has(e) ? 'on' : ''}" data-${prefix}-eq="${esc(e)}">${esc(e)}</button>`).join('')}</div>`;
  }
  function filterExercises(state) {
    const q = state.q.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const favs = new Set(Store.data.favorites || []);
    return H.allExercises().filter(e => {
      if (state.fav && !favs.has(e.id)) return false;
      if (state.eq.size && !state.eq.has(e.equipment)) return false;
      if (state.group) {
        const ms = e.primary.concat(e.secondary);
        if (state.group.startsWith('g:')) {
          const g = state.group.slice(2);
          if (!e.primary.some(m => ExerciseDB.MUSCLE_GROUP[m] === g)) return false;
        } else if (!ms.includes(state.group)) return false;
      }
      if (words.length) {
        const hay = (e.name + ' ' + e.primary.map(m => ExerciseDB.MUSCLES[m]).join(' ')).toLowerCase();
        if (!words.every(w => hay.includes(w))) return false;
      }
      return true;
    });
  }
  /* ---------- exercise info ---------- */
  const isFav = id => (Store.data.favorites || []).includes(id);
  const favBtn = id => `<button type="button" class="fav-btn ${isFav(id) ? 'on' : ''}" data-act="fav-toggle" data-id="${esc(id)}" aria-label="${isFav(id) ? 'Remove from' : 'Add to'} favorites" aria-pressed="${isFav(id)}">${icon('star')}</button>`;
  function toggleFav(id) {
    const f = Store.data.favorites || (Store.data.favorites = []);
    const i = f.indexOf(id);
    i >= 0 ? f.splice(i, 1) : f.push(id);
    Store.save();
    document.dispatchEvent(new CustomEvent('favorites-changed'));
  }
  /** Exercises used most recently, newest first. */
  function recentExercises(limit = 8) {
    const out = [];
    for (const s of H.sortedSessions()) {
      for (const it of s.items) if (!out.includes(it.exId) && H.ex(it.exId).name !== 'Unknown exercise') out.push(it.exId);
      if (out.length >= limit) break;
    }
    return out.slice(0, limit);
  }
  const infoBtn = (id, label) => `<button type="button" class="info-btn" data-act="ex-info" data-id="${esc(id)}" aria-label="About ${esc(label || H.ex(id).name)}" data-tip="Exercise info">${icon('info')}</button>`;

  /** Popup describing an exercise: highlighted muscle figure, description, how-to and your stats. */
  function exerciseInfo(id) {
    const e = H.ex(id);
    const info = ExerciseInfo.get(e);
    const st = H.exerciseStats(Store.data.sessions).find(x => x.exId === id);
    const u = Store.data.settings.unit;
    const tagList = (arr, cls) => arr.map(m => `<span class="tag ${cls}">${ExerciseDB.MUSCLES[m]} <small>· ${ExerciseDB.MUSCLE_GROUP[m]}</small></span>`).join('');
    modal({
      title: e.name, wide: true, cls: 'ex-info-modal',
      body: `<div class="ex-info">
        <div class="ex-info-fig">${Charts.muscleFigure(e)}</div>
        <div class="ex-info-text stack">
          <div class="tags"><span class="tag dim">${esc(e.equipment)}</span><span class="tag dim">${info.kind}</span>${e.custom ? '<span class="tag dim">Custom</span>' : ''}</div>
          <div><h3 class="sub">Targets</h3><div class="tags mt-s">${tagList(e.primary, 'hl-tag-p')}</div></div>
          ${e.secondary.length ? `<div><h3 class="sub">Also works</h3><div class="tags mt-s">${tagList(e.secondary, 'hl-tag-s')}</div></div>` : ''}
          <p>${esc(info.summary)}${info.note ? ' ' + esc(info.note) : ''}</p>
          ${info.custom ? `<p class="custom-desc">${esc(info.custom)}</p>` : ''}
          ${info.steps.length ? `<div><h3 class="sub">How to do it</h3><ol class="steps">${info.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
          ${info.tip || info.equipmentNote ? `<div class="tipbox">${icon('flame')}<div>${info.tip ? `<p>${esc(info.tip)}</p>` : ''}${info.equipmentNote ? `<p class="muted small">${esc(info.equipmentNote)}</p>` : ''}</div></div>` : ''}
          <div class="ex-info-stats">${st
            ? `<span><small>Done</small><b>${st.sessions}×</b></span><span><small>Best set</small><b>${st.bestSet ? `${H.num(st.bestSet.weight) ? H.fmtNum(H.num(st.bestSet.weight), 2) + ' × ' : ''}${esc(st.bestSet.reps)}` : '–'}</b></span><span><small>Est. 1RM</small><b>${st.best1rm ? H.fmtNum(st.best1rm, 1) + ' ' + u : '–'}</b></span>`
            : '<span class="muted small">You haven’t logged this exercise yet.</span>'}</div>
        </div>
      </div>`,
      footer: `<a class="btn ghost" href="#/exercises/${encodeURIComponent(id)}" data-modal-close>History & progress</a><span class="spacer"></span><button class="btn primary" data-modal-close>Close</button>`,
    });
  }

  const muscleTags = e => e.primary.map(m => `<span class="tag">${ExerciseDB.MUSCLES[m]}</span>`).join('') + e.secondary.map(m => `<span class="tag dim">${ExerciseDB.MUSCLES[m]}</span>`).join('');

  /** Opens the picker; resolves to an array of exercise ids (empty if cancelled). */
  function pickExercises({ multi = true, title = 'Add exercises' } = {}) {
    return new Promise(res => {
      const selected = [];
      let done = false;
      const m = modal({
        title, wide: true, cls: 'picker',
        body: `<div class="picker-filters">${exerciseFilterBar(pickerState, 'pk')}</div><div class="picker-list"></div>`,
        footer: `<button class="btn ghost" data-new-ex>${icon('plus')} Custom exercise</button><span class="spacer"></span><button class="btn primary" data-ok disabled>Add</button>`,
        onClose: () => { if (!done) res([]); },
      });
      const el = m.el;
      const listEl = el.querySelector('.picker-list');
      const okBtn = el.querySelector('[data-ok]');
      const updateCount = () => {
        okBtn.disabled = !selected.length;
        okBtn.textContent = selected.length ? `Add ${selected.length}` : 'Add';
      };
      const row = (e, colors) => {
        const idx = selected.indexOf(e.id);
        return `<div class="ex-row ${idx >= 0 ? 'sel' : ''}" data-pick="${e.id}" role="button" tabindex="0" aria-pressed="${idx >= 0}">
          <span class="ex-check">${idx >= 0 ? (multi ? idx + 1 : icon('check')) : ''}</span>
          ${Charts.exerciseThumb(e, '', colors)}
          <span class="ex-main"><b>${esc(e.name)}</b><span class="tags">${muscleTags(e)}</span></span>
          ${favBtn(e.id)}${infoBtn(e.id)}
        </div>`;
      };
      const renderList = () => {
        const items = filterExercises(pickerState);
        const colors = Charts.thumbColors();
        const renderRow = e => row(e, colors);
        const plain = !pickerState.q.trim() && !pickerState.eq.size && !pickerState.group && !pickerState.fav;
        let html = '';
        if (plain) {
          const favs = (Store.data.favorites || []).map(H.ex).filter(e => e.name !== 'Unknown exercise');
          const recents = recentExercises().map(H.ex);
          if (favs.length) html += `<div class="list-head">${icon('star')} Favorites</div>` + favs.map(renderRow).join('');
          if (recents.length) html += `<div class="list-head">${icon('history')} Recent</div>` + recents.map(renderRow).join('');
          if (html) html += '<div class="list-head">All exercises</div>';
        }
        listEl.innerHTML = items.length ? html + items.map(renderRow).join('') : '<div class="empty-mini">No exercises match. Try clearing a filter.</div>';
        updateCount();
      };
      const renderFilters = () => {
        el.querySelector('.picker-filters').innerHTML = exerciseFilterBar(pickerState, 'pk');
        bindFilters();
      };
      const bindFilters = () => {
        const q = el.querySelector('[data-pk-q]');
        q.addEventListener('input', () => { pickerState.q = q.value; renderList(); });
        el.querySelector('[data-pk-group]').addEventListener('change', e => { pickerState.group = e.target.value; renderList(); });
      };
      listEl.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pick]')) { e.preventDefault(); e.target.click(); }
      });
      el.addEventListener('click', e => {
        if (e.target.closest('[data-act=ex-info],[data-act=fav-toggle]')) return; // handled globally; don't toggle selection
        if (e.target.closest('[data-pk-fav]')) { pickerState.fav = !pickerState.fav; renderFilters(); renderList(); return; }
        const chip = e.target.closest('[data-pk-eq]');
        if (chip) {
          const v = chip.getAttribute('data-pk-eq');
          pickerState.eq.has(v) ? pickerState.eq.delete(v) : pickerState.eq.add(v);
          renderFilters(); renderList(); return;
        }
        if (e.target.closest('[data-pk-clear]')) { pickerState.eq.clear(); renderFilters(); renderList(); return; }
        const row = e.target.closest('[data-pick]');
        if (row) {
          const id = row.getAttribute('data-pick');
          if (!multi) { done = true; m.close(); res([id]); return; }
          const i = selected.indexOf(id);
          i >= 0 ? selected.splice(i, 1) : selected.push(id);
          // Keep the focused row mounted. Favorites and Recent can repeat the same exercise.
          listEl.querySelectorAll(`[data-pick].sel, [data-pick="${CSS.escape(id)}"]`).forEach(item => {
            const index = selected.indexOf(item.dataset.pick);
            item.classList.toggle('sel', index >= 0);
            item.setAttribute('aria-pressed', String(index >= 0));
            item.querySelector('.ex-check').textContent = index >= 0 ? String(index + 1) : '';
          });
          updateCount();
          return;
        }
        if (e.target.closest('[data-ok]')) { done = true; m.close(); res(selected.slice()); return; }
        if (e.target.closest('[data-new-ex]')) {
          customExerciseForm().then(id => { if (id) { selected.push(id); pickerState.q = ''; renderFilters(); renderList(); } });
        }
      });
      const onFav = () => renderList();
      document.addEventListener('favorites-changed', onFav);
      const obs = new MutationObserver(() => { if (!document.body.contains(el)) { document.removeEventListener('favorites-changed', onFav); obs.disconnect(); } });
      obs.observe(document.getElementById('modal-root'), { childList: true });
      bindFilters();
      renderList();
    });
  }

  /** Create / edit a custom exercise. Resolves to the id (or null). */
  function customExerciseForm(existing) {
    return new Promise(res => {
      let done = false;
      const e = existing || { name: '', primary: [], secondary: [], equipment: 'Other' };
      const muscleChecks = (name, sel) => `<div class="check-grid">${Object.entries(ExerciseDB.MUSCLES).map(([k, v]) => `<label class="check"><input type="checkbox" name="${name}" value="${k}" ${sel.includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div>`;
      const m = modal({
        title: existing ? 'Edit exercise' : 'New custom exercise', wide: true,
        body: `<form class="stack">
          <label class="field"><span>Name</span><input name="name" value="${esc(e.name)}" required autofocus placeholder="e.g. Cable Y-Raise (Cable)"></label>
          <div class="row gap wrap">
            <label class="field grow"><span>Equipment</span><select name="equipment">${Object.values(ExerciseDB.EQUIPMENT).map(q => `<option ${q === e.equipment ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
            <label class="field grow"><span>Logged as</span><select name="type">${Object.entries(H.TYPE_LABEL).map(([k, v]) => `<option value="${k}" ${H.exType(e) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          </div>
          <div class="field"><span>Primary muscles</span>${muscleChecks('primary', e.primary)}</div>
          <div class="field"><span>Secondary muscles</span>${muscleChecks('secondary', e.secondary)}</div>
          <label class="field"><span>Description / how-to (optional)</span><textarea name="description" rows="3" placeholder="Setup, cues, machine settings…">${esc(e.description || '')}</textarea></label>
        </form>`,
        footer: `<button class="btn ghost" data-modal-close>Cancel</button><button class="btn primary" data-ok>Save</button>`,
        onClose: () => { if (!done) res(null); },
      });
      m.el.querySelector('[data-ok]').onclick = () => {
        const f = m.el.querySelector('form');
        const name = f.name.value.trim();
        const primary = [...f.querySelectorAll('[name=primary]:checked')].map(i => i.value);
        const secondary = [...f.querySelectorAll('[name=secondary]:checked')].map(i => i.value).filter(x => !primary.includes(x));
        if (!name) { toast('Give the exercise a name'); return; }
        if (!primary.length) { toast('Pick at least one primary muscle'); return; }
        const list = Store.data.customExercises;
        let id;
        if (existing) {
          Object.assign(existing, { name, primary, secondary, equipment: f.equipment.value, type: f.type.value, description: f.description.value.trim() });
          id = existing.id;
        } else {
          id = 'custom-' + H.uid();
          list.push({ id, name, primary, secondary, equipment: f.equipment.value, type: f.type.value, description: f.description.value.trim(), custom: true });
        }
        Store.save();
        H.rebuildExIndex();
        done = true; m.close(); res(id);
        toast('Exercise saved');
      };
    });
  }

  /* ---------- plate calculator ---------- */
  const PLATE_SETS = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
  const PLATE_COLORS = { 25: '#d9443a', 20: '#3a7bd5', 15: '#e2b31f', 10: '#2fa45b', 5: '#e8e8e8', 2.5: '#3c3c3c', 1.25: '#b9bcc0', 45: '#3a7bd5', 35: '#e2b31f' };
  const barWeight = () => H.num(Store.data.settings.barWeight) || (Store.data.settings.unit === 'lb' ? 45 : 20);
  /** Plates per side for a barbell total. Returns {bar, perSide:[...], leftover}. */
  function plates(total) {
    const bar = barWeight();
    let side = (H.num(total) - bar) / 2;
    const out = [];
    if (!(side > 0)) return { bar, perSide: out, leftover: side < 0 ? side * 2 : 0 };
    for (const p of PLATE_SETS[Store.data.settings.unit] || PLATE_SETS.kg) {
      while (side >= p - 1e-9) { out.push(p); side -= p; }
    }
    return { bar, perSide: out, leftover: Math.round(side * 2 * 100) / 100 };
  }
  function plateSvg(perSide) {
    const max = Math.max(...(PLATE_SETS[Store.data.settings.unit] || PLATE_SETS.kg));
    let x = 150;
    const rects = perSide.map(p => {
      const h = 30 + (p / max) * 90, w = p >= 10 ? 16 : 11;
      const r = `<rect x="${x}" y="${80 - h / 2}" width="${w}" height="${h}" rx="3" fill="${PLATE_COLORS[p] || '#888'}" stroke="rgba(0,0,0,.35)"/>`;
      x += w + 3;
      return r;
    }).join('');
    return `<svg viewBox="0 0 360 160" class="plate-svg" role="img" aria-label="Plates on one side">
      <rect x="10" y="74" width="140" height="12" rx="3" fill="var(--baseline)"/><rect x="138" y="64" width="12" height="32" rx="2" fill="var(--muted)"/>
      <rect x="150" y="76" width="200" height="8" rx="3" fill="var(--baseline)"/>${rects}</svg>`;
  }
  function plateModal(initial, onUse) {
    const u = Store.data.settings.unit;
    let total = H.num(initial) || barWeight();
    const m = modal({
      title: 'Plate calculator',
      body: `<div class="plate-calc">
        <div class="row gap-s center"><button class="btn" data-pc="-1">−</button><input class="pc-total" inputmode="decimal" value="${total}"><span class="muted">${u}</span><button class="btn" data-pc="1">+</button></div>
        <div data-pc-out></div>
        <p class="muted small">Bar ${barWeight()} ${u} (change in Settings). Plates are per side.</p>
      </div>`,
      footer: onUse ? `<button class="btn ghost" data-modal-close>Close</button><button class="btn primary" data-pc-use>Use this weight</button>` : '',
    });
    const inp = m.el.querySelector('.pc-total');
    const draw = () => {
      const r = plates(total);
      m.el.querySelector('[data-pc-out]').innerHTML = `${plateSvg(r.perSide)}
        <div class="plate-list">${r.perSide.length ? r.perSide.map(p => `<span class="plate-chip" style="--pc:${PLATE_COLORS[p] || '#888'}">${H.fmtNum(p, 2)}</span>`).join('') : '<span class="muted">Just the bar</span>'}</div>
        ${r.leftover ? `<p class="small warn-text">${r.leftover > 0 ? `${H.fmtNum(r.leftover, 2)} ${u} can't be made with standard plates` : `Less than the bar (${r.bar} ${u})`}</p>` : ''}`;
    };
    m.el.addEventListener('click', ev => {
      const b = ev.target.closest('[data-pc]');
      if (b) { const inc = H.num(Store.data.settings.increment) || (u === 'lb' ? 5 : 2.5); total = Math.max(0, total + (+b.dataset.pc) * inc); inp.value = total; draw(); }
      if (ev.target.closest('[data-pc-use]')) { onUse(String(total)); m.close(); }
    });
    inp.addEventListener('input', () => { total = H.num(inp.value) || 0; draw(); });
    draw();
  }

  /* ---------- sound ---------- */
  let actx;
  function beep(times = 3) {
    if (!Store.data.settings.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      for (let i = 0; i < times; i++) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = i === times - 1 ? 1320 : 880;
        o.connect(g); g.connect(actx.destination);
        const t = actx.currentTime + i * 0.25;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        o.start(t); o.stop(t + 0.2);
      }
    } catch (e) { /* audio unavailable */ }
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
  /** Short UI sounds: 'tick' when a set is ticked off, 'pr' for a personal record. */
  function sound(kind = 'tick') {
    if (Store.data.settings.setSound === false) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const now = actx.currentTime;
      // a soft bell: sine tone + quiet octave overtone, fast attack, smooth decay
      const bell = (freq, at, dur, vol) => {
        [[freq, vol], [freq * 2, vol * 0.25]].forEach(([f, v]) => {
          const o = actx.createOscillator(), g = actx.createGain();
          o.type = 'sine';
          o.frequency.value = f;
          o.connect(g); g.connect(actx.destination);
          g.gain.setValueAtTime(0.0001, now + at);
          g.gain.exponentialRampToValueAtTime(v, now + at + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
          o.start(now + at); o.stop(now + at + dur + 0.02);
        });
      };
      if (kind === 'pr') [1046.5, 1318.5, 1568, 2093].forEach((f, i) => bell(f, i * 0.085, i === 3 ? 0.6 : 0.25, 0.22));
      else { bell(880, 0, 0.12, 0.18); bell(1318.5, 0.07, 0.22, 0.16); }
    } catch (e) { /* audio unavailable */ }
  }

  // unlock audio on first interaction (mobile browsers)
  document.addEventListener('pointerdown', () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume(); } catch (e) {} }, { once: true });

  /* ---------- countdown timer (rest + manual) ---------- */
  const Timer = {
    end: 0, total: 0, label: 'Rest', paused: 0, int: null,
    // 'timer-started' / 'timer-stopped' on document let other code react (js/mobile.js: notifications)
    start(sec, label = 'Rest') {
      if (!sec || sec <= 0) return;
      this.total = sec; this.end = Date.now() + sec * 1000; this.paused = 0; this.label = label;
      this.run();
      document.dispatchEvent(new CustomEvent('timer-started', { detail: { sec, label } }));
    },
    run() {
      clearInterval(this.int);
      this.int = setInterval(() => this.tick(), 250);
      this.tick();
    },
    remaining() { return this.paused ? this.paused : Math.max(0, (this.end - Date.now()) / 1000); },
    add(sec) {
      if (!this.end && !this.paused) return;
      if (this.paused) this.paused = Math.max(1, this.paused + sec);
      else this.end += sec * 1000;
      this.total = Math.max(this.total + sec, this.remaining());
      this.tick();
    },
    togglePause() {
      if (this.paused) {
        this.end = Date.now() + this.paused * 1000;
        this.paused = 0;
        this.run();
      } else {
        this.paused = this.remaining();
        clearInterval(this.int);
        this.tick();
      }
    },
    stop() {
      clearInterval(this.int); this.end = 0; this.paused = 0; this.render(false);
      document.dispatchEvent(new CustomEvent('timer-stopped'));
    },
    tick() {
      const r = this.remaining();
      if (r <= 0 && !this.paused) {
        clearInterval(this.int);
        this.end = 0;
        beep();
        // desktop notification when the window isn't in front (e.g. you switched to music)
        if ((document.hidden || !document.hasFocus()) && 'Notification' in window && Notification.permission !== 'denied') {
          try { new Notification(this.label === 'Timer' ? 'Timer finished' : 'Rest is over', { body: this.label === 'Timer' ? 'Your countdown has ended.' : `${this.label.replace(/^Rest · /, '')} — time for the next set.`, silent: true }); } catch (e) {}
        }
        this.render(true, true);
        setTimeout(() => { if (!this.end) this.render(false); }, 2500);
        return;
      }
      this.render(true);
    },
    render(show, finished) {
      const el = document.getElementById('timerbar');
      if (!show) { this.display = null; el.hidden = true; document.body.classList.remove('has-timer'); return; }
      const r = this.remaining();
      const pct = finished ? 100 : (1 - r / (this.total || 1)) * 100;
      const time = finished ? '0:00' : H.fmtDur(Math.ceil(r));
      const mode = finished ? 'finished' : this.paused ? 'paused' : 'running';
      const prev = this.display;
      // Preserve button focus and pointer targets across the four ticks per second.
      if (prev && prev.mode === mode && prev.label === this.label) {
        if (prev.pct !== pct) prev.progress.style.width = pct + '%';
        if (prev.time !== time) prev.clock.textContent = time;
        prev.pct = pct;
        prev.time = time;
        return;
      }
      el.hidden = false;
      document.body.classList.add('has-timer');
      el.innerHTML = `
        <div class="tb-progress" style="width:${pct}%"></div>
        <div class="tb-inner">
          <span class="tb-label">${finished ? 'Time’s up!' : esc(this.label)}</span>
          <span class="tb-time">${time}</span>
          <span class="tb-actions">
            <button class="btn sm ghost" data-act="timer-add" data-sec="-15">−15</button>
            <button class="btn sm ghost" data-act="timer-add" data-sec="15">+15</button>
            ${finished ? '' : `<button class="icon-btn" data-act="timer-pause" aria-label="Pause">${icon(this.paused ? 'play' : 'pause')}</button>`}
            <button class="btn sm" data-act="timer-stop">${finished ? 'Close' : 'Skip'}</button>
          </span>
        </div>`;
      this.display = { mode, label: this.label, time, pct, progress: el.querySelector('.tb-progress'), clock: el.querySelector('.tb-time') };
    },
  };

  /* ---------- stopwatch ---------- */
  const Stopwatch = { start: 0, acc: 0, laps: [], int: null,
    running() { return !!this.start; },
    elapsed() { return this.acc + (this.start ? Date.now() - this.start : 0); },
  };

  function timerModal() {
    const presets = [30, 45, 60, 90, 120, 180, 240, 300];
    const m = modal({
      title: 'Timer',
      body: `
        <section class="stack">
          <h3 class="sub">Countdown</h3>
          <div class="chips">${presets.map(s => `<button class="chip" data-cd="${s}">${s < 60 ? s + 's' : H.fmtDur(s)}</button>`).join('')}</div>
          <div class="row gap"><input type="number" min="1" placeholder="Custom seconds" class="grow" data-cd-custom inputmode="numeric"><button class="btn primary" data-cd-go>Start</button></div>
        </section>
        <hr>
        <section class="stack">
          <h3 class="sub">Stopwatch</h3>
          <div class="sw-display" data-sw-time>0:00.0</div>
          <div class="row gap center"><button class="btn primary" data-sw-toggle>Start</button><button class="btn ghost" data-sw-lap>Lap</button><button class="btn ghost" data-sw-reset>Reset</button></div>
          <ol class="laps" data-sw-laps></ol>
        </section>`,
      onClose: () => clearInterval(Stopwatch.int),
    });
    const el = m.el;
    const fmtSw = ms => { const s = ms / 1000; return `${H.fmtDur(Math.floor(s))}.${Math.floor((ms % 1000) / 100)}`; };
    const display = el.querySelector('[data-sw-time]');
    const tick = () => { display.textContent = fmtSw(Stopwatch.elapsed()); };
    const draw = () => {
      tick();
      el.querySelector('[data-sw-toggle]').textContent = Stopwatch.running() ? 'Stop' : Stopwatch.acc ? 'Resume' : 'Start';
      el.querySelector('[data-sw-laps]').innerHTML = Stopwatch.laps.map((l, i) => `<li><span>Lap ${i + 1}</span><b>${fmtSw(l)}</b></li>`).join('');
    };
    const loop = () => { clearInterval(Stopwatch.int); Stopwatch.int = setInterval(tick, 100); };
    if (Stopwatch.running()) loop();
    draw();
    el.addEventListener('click', e => {
      const cd = e.target.closest('[data-cd]');
      if (cd) { Timer.start(+cd.dataset.cd, 'Timer'); m.close(); return; }
      if (e.target.closest('[data-cd-go]')) {
        const v = +el.querySelector('[data-cd-custom]').value;
        if (v > 0) { Timer.start(v, 'Timer'); m.close(); }
        return;
      }
      if (e.target.closest('[data-sw-toggle]')) {
        if (Stopwatch.running()) { Stopwatch.acc = Stopwatch.elapsed(); Stopwatch.start = 0; clearInterval(Stopwatch.int); }
        else { Stopwatch.start = Date.now(); loop(); }
        draw();
      }
      if (e.target.closest('[data-sw-lap]') && Stopwatch.elapsed()) { Stopwatch.laps.push(Stopwatch.elapsed()); draw(); }
      if (e.target.closest('[data-sw-reset]')) { Stopwatch.start = 0; Stopwatch.acc = 0; Stopwatch.laps = []; clearInterval(Stopwatch.int); draw(); }
    });
  }

  window.UI = { _modal: { stack, onModalKey }, sound, infoBtn, favBtn, toggleFav, recentExercises, haptic, plates, plateModal, barWeight, exerciseInfo, icon, toast, modal, closeModal: close, confirm, prompt, pickExercises, customExerciseForm, filterExercises, exerciseFilterBar, muscleTags, Timer, timerModal, beep };
})();
