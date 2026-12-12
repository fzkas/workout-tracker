// Deleting a logged workout, a routine or a program shows Undo, which puts it back in its place
// (DataIO.removeWithUndo in js/dataio.js, used by history.js, workouts.js and programs.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv } = require('./helpers');

const KEY = 'workout-tracker-v1';
const data = () => JSON.stringify({
  version: 1,
  sessions: [{ id: 's1', name: 'One', start: 1, end: 2, items: [] }, { id: 's2', name: 'Two', start: 3, end: 4, items: [] }, { id: 's3', name: 'Three', start: 5, end: 6, items: [] }],
  workouts: [{ id: 'w1', name: 'Push', items: [] }, { id: 'w2', name: 'Pull', items: [] }],
  programs: [{ id: 'p1', name: 'PPL', weeks: 4, daysPerWeek: 3, routineIds: [], active: true }, { id: 'p2', name: 'Other', weeks: 4, daysPerWeek: 3, routineIds: [], active: false }],
});
async function setup() {
  return await appEnv({ storage: { [KEY]: data() }, files: ['js/dataio.js', 'js/views/workouts.js', 'js/views/history.js', 'js/views/programs.js'] });
}
const ids = list => list.map(x => x.id).join();
const saved = (env, key) => ids(JSON.parse(env.localStorage.getItem(KEY))[key]);

for (const [key, act, id, before, after] of [
  ['sessions', 'sess-del', 's2', 's1,s2,s3', 's1,s3'],
  ['workouts', 'tpl-del', 'w1', 'w1,w2', 'w2'],
  ['programs', 'program-del', 'p1', 'p1,p2', 'p2'],
]) {
  test(`${act}: deleted, saved, and Undo puts it back in its place`, async () => {
    const env = await setup();
    await env.ctx.App.actions[act]({ dataset: { id } });
    assert.equal(ids(env.ctx.Store.data[key]), after);
    assert.equal(saved(env, key), after);
    const t = env.toasts.at(-1);
    assert.equal(t.opts.action, 'Undo');
    t.opts.onAction();
    assert.equal(ids(env.ctx.Store.data[key]), before);
    assert.equal(saved(env, key), before);
    t.opts.onAction();
    assert.equal(ids(env.ctx.Store.data[key]), before, 'a second Undo does nothing');
  });
}

test('an undone program comes back inactive if another one was started meanwhile', async () => {
  const env = await setup();
  await env.ctx.App.actions['program-del']({ dataset: { id: 'p1' } });
  env.ctx.Store.data.programs[0].active = true; // p2 started
  env.toasts.at(-1).opts.onAction();
  assert.deepEqual(env.ctx.Store.data.programs.map(p => `${p.id}:${p.active}`).join(), 'p1:false,p2:true');
});

test('Undo does nothing once the data was replaced (e.g. a backup was imported)', async () => {
  const env = await setup();
  await env.ctx.App.actions['tpl-del']({ dataset: { id: 'w1' } });
  env.ctx.Store.replace({ version: 1, workouts: [], sessions: [] });
  env.toasts.at(-1).opts.onAction();
  assert.equal(env.ctx.Store.data.workouts.length, 0);
});

test('cancelling the confirm deletes nothing', async () => {
  const env = await appEnv({ storage: { [KEY]: data() }, confirm: false, files: ['js/dataio.js', 'js/views/workouts.js', 'js/views/history.js', 'js/views/programs.js'] });
  await env.ctx.App.actions['sess-del']({ dataset: { id: 's1' } });
  assert.equal(ids(env.ctx.Store.data.sessions), 's1,s2,s3');
});
