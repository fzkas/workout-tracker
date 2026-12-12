import {
  TARGET_FIELD, makeItem, makeSet, fromTemplate, fromSession, defaultName, recomputePRs, previousSetFor,
  markSetDone, addWarmups, restSeconds, finishSession, replaceSession,
} from '../session.js';
import { App, Views } from '../app.js';
import { H } from '../calc.js';
import { Store } from '../store.js';
import { UI } from '../ui.js';
import { ItemOps } from './workouts.js';

const { esc } = H;
const icon = UI.icon;

let editing = null; // a cloned past session being edited (#/history/:id/edit)
let editingFrom = ''; // the same session as JSON when editing began, to spot unsaved changes
/** ms timestamp → value for <input type="datetime-local"> (local time) */
const localInput = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const mode = () => (App.route.name === 'history' ? 'edit' : 'live');
const cur = () => (mode() === 'edit' ? editing : Store.data.active);

async function begin(session) {
  if (Store.data.active) {
    const ok = await UI.confirm(`“${Store.data.active.name}” is still in progress. Discard it and start a new workout?`, { ok: 'Discard & start', danger: true });
    if (!ok) { App.go('session'); return; }
  }
  Store.data.active = session;
  Store.save();
  App.go('session');
}

App.on({
  'start-empty': () => begin({ id: H.uid(), name: defaultName(), workoutId: null, start: Date.now(), end: null, notes: '', items: [] }),
  'start-workout': el => { const w = Store.data.workouts.find(x => x.id === el.dataset.id); if (w) begin(fromTemplate(w)); },
  'repeat-session': el => { const s = Store.data.sessions.find(x => x.id === el.dataset.id); if (s) begin(fromSession(s)); },
});

const prevText = (p, e) => (p ? H.fmtSet(p, e, true) : '–');

function itemCard(s, it, i, info, n) {
  const e = H.ex(it.exId), t = H.exType(e), F = H.typeFields(t);
  const labels = ItemOps.setLabels(it.sets);
  const prev = H.lastSetsFor(it.exId, s.id);
  const done = it.sets.filter(x => x.done).length;
  const ph = (x, f, p) => esc(x[TARGET_FIELD[f]] || (p && p[f]) || (f === 'time' ? '0:00' : '0'));
  const sugCls = x => (it.sug && x.type !== 'W' && x.type !== 'D' ? 'sug' : '');
  return `<div class="card item-card ${info ? 'in-ss' : ''} ${info && info.pos === 1 ? 'ss-first' : ''} ${info && info.last ? 'ss-last' : ''}" data-item="${i}">
    ${info && info.pos === 1 ? `<div class="ss-label">${icon('link')} Superset ${info.letter} · ${info.size} exercises, rest after the last one</div>` : ''}
    ${ItemOps.itemHeader('sess', it, i, info, n, `<span class="item-count">${done}/${it.sets.length}</span><button class="icon-btn" data-act="item-replace" data-ctx="sess" data-i="${i}" aria-label="Replace" data-tip="Replace exercise">${icon('edit')}</button>`)}
    ${it.sug && mode() === 'live' ? `<div class="sug-line">${icon('trend')} <span>Progression: <b>${esc(it.sug)}</b> vs last time</span></div>` : ''}
    ${ItemOps.itemOptions('sess', it, i, info, n)}
    <div class="sets live-sets">
      <div class="set-row set-head"><span>Set</span><span>Previous</span><span>${F.aLabel}</span><span>${F.bLabel}</span><span>${icon('check')}</span></div>
      ${it.sets.map((x, j) => {
        const p = previousSetFor(prev, it.sets, j);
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

/** Duration, volume, sets and PR count in the session bar. */
function barStats(s, st = H.sessionStats(s)) {
  const prs = s.items.reduce((a, it) => a + it.sets.filter(x => x.pr).length, 0);
  return `<span><small>Duration</small><b data-clock-since="${s.start}">${H.fmtDur(st.duration)}</b></span>
        <span><small>Volume</small><b data-live="volume">${H.fmtVol(st.volume)}</b></span>
        <span><small>Sets</small><b data-live="sets">${st.sets}</b></span>
        ${prs ? `<span><small>PRs</small><b class="pr-count">${icon('trophy')} ${prs}</b></span>` : ''}`;
}

/**
 * After a set is ticked or unticked, redraw only what that can change: the cards of that exercise (PR flags
 * can move between them) and the stats in the session bar, not the whole page. Anything missing → full refresh.
 */
function refreshSets(s, exId) {
  const view = document.getElementById('view');
  const info = ItemOps.info(s.items), n = s.items.length;
  const cards = [];
  for (let i = 0; i < n; i++) {
    if (s.items[i].exId !== exId) continue;
    const el = view.querySelector(`.item-card[data-item="${i}"]`);
    if (!el) return App.refresh();
    cards.push([el, itemCard(s, s.items[i], i, info[i], n)]);
  }
  const stats = mode() === 'live' ? view.querySelector('.session-bar .sb-stats') : null;
  if (mode() === 'live' && !stats) return App.refresh();
  cards.forEach(([el, html]) => { el.outerHTML = html; });
  if (stats) stats.innerHTML = barStats(s);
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
  return `<div class="session-bar glass">
    <div class="sb-main">
      <input class="sb-name" data-in="sess-name" value="${esc(s.name)}" aria-label="Workout name">
      <div class="sb-stats">${barStats(s, st)}</div>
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

Views.session = { title: 'Workout', render: renderSession };
Views.session.renderEdit = id => {
  if (!editing || editing.id !== id) {
    const s = Store.data.sessions.find(x => x.id === id);
    if (!s) return '<div class="empty card"><h2>Workout not found</h2></div>';
    editing = H.clone(s);
    editingFrom = JSON.stringify(editing);
  }
  return renderSession();
};
Views.session.begin = begin;
ItemOps.ctx.sess = {
  get: cur,
  afterSets: (s, it) => recomputePRs(s, it.exId),
  save: () => { if (mode() === 'live') Store.save(); },
  makeItem,
  makeSet,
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

function completeSet(session, itemIndex, setIndex) {
  if (!markSetDone(session, itemIndex, setIndex)) return false;
  const item = session.items[itemIndex];
  const set = item.sets[setIndex];
  const exercise = H.ex(item.exId);
  UI.haptic('light');
  UI.sound(set.pr && mode() === 'live' ? 'pr' : 'tick');
  if (set.pr && mode() === 'live') {
    UI.haptic('success');
    UI.toast(`🏆 New PR · ${exercise.name} — ${set.pr.join(', ')}`, { duration: 3500 });
  }
  const seconds = restSeconds(session, itemIndex, setIndex);
  if (mode() === 'live' && seconds) UI.Timer.start(seconds, `Rest · ${exercise.name}`);
  return true;
}
Views.session.completeSet = completeSet;

App.on({
  'set-copy-prev': el => {
    const session = cur();
    const item = session.items[+el.dataset.i];
    const previous = previousSetFor(H.lastSetsFor(item.exId, session.id), item.sets, +el.dataset.j);
    if (!previous) return;
    const set = item.sets[+el.dataset.j];
    ['weight', 'reps', 'time', 'dist'].forEach(field => { if (previous[field] != null) set[field] = previous[field]; });
    ItemOps.ctx.sess.save(); App.refresh();
  },
  'set-done': el => {
    const session = cur();
    const itemIndex = +el.dataset.i, setIndex = +el.dataset.j;
    const item = session.items[itemIndex];
    const set = item.sets[setIndex];
    if (!set.done) {
      if (!completeSet(session, itemIndex, setIndex)) {
        const fields = H.typeFields(H.exType(H.ex(item.exId)));
        UI.toast(`Enter ${fields.bLabel.toLowerCase()} first`);
        const row = el.closest('.set-row');
        const input = row && row.querySelector(`[data-f=${fields.b}]`);
        if (input) input.focus();
        return;
      }
    } else {
      set.done = false;
      recomputePRs(session, item.exId);
    }
    ItemOps.ctx.sess.save();
    refreshSets(session, item.exId);
    document.dispatchEvent(new CustomEvent('session-changed'));
  },
  'warmups': el => {
    const session = cur();
    const item = session.items[+el.dataset.i];
    const exercise = H.ex(item.exId);
    const { workingWeight, count } = addWarmups(item, isBarbell(exercise) ? UI.barWeight() : 0);
    ItemOps.ctx.sess.save(); App.refresh();
    UI.toast(workingWeight ? `Added ${count} warm-up set${count === 1 ? '' : 's'} up to ${H.fmtNum(workingWeight, 2)} ${Store.data.settings.unit}` : 'Added a warm-up set — enter your working weight for smart warm-ups');
  },
  'plates-item': el => {
    const session = cur();
    const item = session.items[+el.dataset.i];
    const set = item.sets.find(y => !y.done && y.type !== 'W') || item.sets[0];
    UI.plateModal(set ? (set.weight || set.tw) : '', v => {
      if (set) { set.weight = v; ItemOps.ctx.sess.save(); App.refresh(); }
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
    const done = finishSession(s);
    Store.save();
    UI.Timer.stop();
    document.dispatchEvent(new CustomEvent('workout-finished', { detail: done }));
    App.go('summary/' + done.id);
  },
  'sess-discard': async () => {
    if (await UI.confirm('Discard this workout? Logged sets will be lost.', { ok: 'Discard', danger: true })) discard();
  },
  'edit-save': () => {
    const saved = replaceSession(editing);
    if (!saved) { editing = null; UI.toast('This workout was deleted, so the changes could not be saved'); App.go('history'); return; }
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
