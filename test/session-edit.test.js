// Editing a past workout (js/views/session.js, #/history/:id/edit): invalid dates/durations are refused,
// leaving with unsaved changes asks first, and saving a workout that was deleted meanwhile is reported.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, settle, HOUR } = require('./helpers');

const START = Date.UTC(2026, 2, 1, 17);
const data = JSON.stringify({
  version: 1, workouts: [],
  sessions: [{ id: 'abc', name: 'Push', start: START, end: START + HOUR, notes: '', items: [
    { uid: 'i1', exId: 'bench-press-barbell', group: null, rest: 90, note: '', sets: [{ uid: 'x', type: 'N', weight: '100', reps: '5', done: true }] },
  ] }],
});

async function setup(confirm = true) {
  const env = await appEnv({ storage: { 'workout-tracker-v1': data }, confirm, realUI: true, files: ['js/views/workouts.js', 'js/views/session.js', 'js/views/dashboard.js', 'js/views/history.js'] });
  const { ctx } = env;
  ctx.location.hash = '#/history/abc/edit';
  ctx.App.render();
  // navigate like the browser does: change the hash, then fire hashchange (app.js renders, session.js checks)
  env.navigate = async hash => { ctx.location.hash = hash; env.fire('window', 'hashchange'); await settle(); };
  env.saved = () => JSON.parse(env.localStorage.getItem('workout-tracker-v1')).sessions[0];
  return env;
}

test('the edit page renders', async () => {
  const env = await setup();
  assert.match(env.view.innerHTML, /Edit workout/);
  assert.match(env.view.innerHTML, /data-ch="edit-start"/);
});

test('clearing or garbling the start time is refused; the field goes back to the old value', async () => {
  const env = await setup();
  const { App } = env.ctx;
  const el = { value: '' };
  App.changes['edit-start'](el);
  assert.match(env.toasts.at(-1).msg, /valid start date/);
  assert.match(el.value, /^2026-03-01T\d\d:00$/);
  App.changes['edit-start']({ value: 'nonsense' });

  App.actions['edit-save']();
  await settle();
  assert.equal(env.saved().start, START, 'start was never NaN/null');
  assert.equal(env.saved().end, START + HOUR);
});

test('a valid start time moves the workout and keeps its duration', async () => {
  const env = await setup();
  const local = new Date(START + 2 * HOUR);
  const pad = n => String(n).padStart(2, '0');
  const value = `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}T${pad(local.getHours())}:${pad(local.getMinutes())}`;
  env.ctx.App.changes['edit-start']({ value });
  env.ctx.App.actions['edit-save']();
  await settle();
  assert.equal(env.saved().start, START + 2 * HOUR);
  assert.equal(env.saved().end - env.saved().start, HOUR);
});

test('duration must be at least a minute', async () => {
  const env = await setup();
  const el = { value: '0' };
  env.ctx.App.changes['edit-dur'](el);
  assert.match(env.toasts.at(-1).msg, /at least 1 minute/);
  assert.equal(el.value, 60);
  env.ctx.App.changes['edit-dur']({ value: '45' });
  env.ctx.App.actions['edit-save']();
  await settle();
  assert.equal(env.saved().end - env.saved().start, 45 * 60000);
});

test('leaving with unsaved changes asks; "keep editing" returns with the changes intact', async () => {
  const env = await setup(false);
  env.ctx.App.inputs['sess-name']({ value: 'Push (heavy)' });
  await env.navigate('#/history');
  assert.equal(env.asked.length, 1);
  assert.match(env.asked[0], /Discard the changes/);
  assert.equal(env.ctx.location.hash, '#/history/abc/edit', 'sent back to the edit page');
  env.fire('window', 'hashchange');
  await settle();
  assert.match(env.view.innerHTML, /value="Push \(heavy\)"/, 'typed name still there');
  assert.equal(env.asked.length, 1, 'returning to the edit page does not ask again');
});

test('leaving with unsaved changes and choosing Discard drops them', async () => {
  const env = await setup(true);
  env.ctx.App.inputs['sess-name']({ value: 'Changed' });
  await env.navigate('#/history');
  assert.equal(env.ctx.location.hash, '#/history');
  env.ctx.location.hash = '#/history/abc/edit';
  env.ctx.App.render();
  assert.match(env.view.innerHTML, /value="Push"/, 'fresh copy of the saved workout');
  assert.equal(env.saved().name, 'Push');
});

test('leaving without changes, or after saving, does not ask', async () => {
  const env = await setup(false);
  await env.navigate('#/history');
  assert.equal(env.asked.length, 0);

  const env2 = await setup(false);
  env2.ctx.App.inputs['sess-name']({ value: 'Saved name' });
  env2.ctx.App.actions['edit-save']();
  env2.fire('window', 'hashchange');
  await settle();
  assert.equal(env2.asked.length, 0);
  assert.equal(env2.saved().name, 'Saved name');
});

test('saving a workout that was deleted meanwhile says so instead of losing the edit silently', async () => {
  const env = await setup();
  env.ctx.Store.data.sessions = [];
  env.ctx.App.actions['edit-save']();
  assert.match(env.toasts.at(-1).msg, /was deleted/);
  assert.equal(env.ctx.Store.data.sessions.length, 0);
  assert.equal(env.ctx.Store.data.sessions['-1'], undefined, 'no stray "-1" property on the array');
});
