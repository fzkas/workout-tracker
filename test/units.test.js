// Switching the weight unit converts stored weights (js/calc.js, js/views/settings.js) and the own CSV
// format's weight_unit column is honoured on import (js/dataio.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv, appEnv, plain, settle } = require('./helpers');

const KEY = 'workout-tracker-v1';
const sets = w => [{ uid: 'x', type: 'N', weight: w, reps: '5' }];
const data = () => ({
  version: 1,
  workouts: [{ id: 'w', name: 'R', items: [{ uid: 'i', exId: 'e', sets: sets('60') }] }],
  sessions: [{ id: 's', name: 'S', start: 1, end: 2, items: [{ uid: 'i', exId: 'e', sets: [...sets('100'), { uid: 'y', type: 'N', weight: '', reps: '8' }] }] }],
  active: { id: 'a', name: 'A', start: 3, items: [{ uid: 'i', exId: 'e', sets: sets('82.5') }] },
  measurements: [{ id: 'm', date: '2026-01-01', weight: 80, height: 180 }],
  settings: { unit: 'kg', increment: '2.5', barWeight: '' },
});
const weights = d => [d.workouts[0].items[0].sets[0].weight, d.sessions[0].items[0].sets[0].weight, d.sessions[0].items[0].sets[1].weight,
  d.active.items[0].sets[0].weight, d.measurements[0].weight, d.measurements[0].height, d.settings.increment, d.settings.barWeight, d.settings.unit];

test('convertWeights converts every stored weight, keeps blanks, types and heights', async () => {
  const { H } = (await storeEnv()).ctx;
  const d = H.convertWeights(data(), 'kg', 'lb');
  assert.deepEqual(plain(weights(d)), ['132.28', '220.46', '', '181.88', 176.37, 180, '5.51', '', 'lb']);
});

test('kg → lb → kg gives back the same numbers', async () => {
  const { H } = (await storeEnv()).ctx;
  const d = H.convertWeights(H.convertWeights(data(), 'kg', 'lb'), 'lb', 'kg');
  assert.deepEqual(plain(weights(d)), ['60', '100', '', '82.5', 80, 180, '2.5', '', 'kg']);
});

async function settingsEnv(confirm = true) {
  return await appEnv({ storage: { [KEY]: JSON.stringify(data()) }, files: ['js/dataio.js', 'js/views/settings.js'], confirm });
}
const pick = (env, v) => env.ctx.App.actions['set-setting']({ dataset: { k: 'unit', v } });

test('Settings: switching to lb converts, keeps a safety copy, and Undo brings kg back', async () => {
  const env = await settingsEnv();
  await pick(env, 'lb');
  assert.equal(env.ctx.Store.data.settings.unit, 'lb');
  assert.equal(env.ctx.Store.data.sessions[0].items[0].sets[0].weight, '220.46');
  assert.equal(JSON.parse(env.localStorage.getItem(KEY)).sessions[0].items[0].sets[0].weight, '220.46', 'saved');
  assert.equal((await env.ctx.Store.loadSnapshot()).reason, 'unit');
  const t = env.toasts[env.toasts.length - 1];
  assert.equal(t.opts.action, 'Undo');
  await t.opts.onAction();
  await settle();
  assert.equal(env.ctx.Store.data.settings.unit, 'kg');
  assert.equal(env.ctx.Store.data.sessions[0].items[0].sets[0].weight, '100');
});

test('Settings: cancelling the unit switch changes nothing', async () => {
  const env = await settingsEnv(false);
  await pick(env, 'lb');
  assert.equal(env.ctx.Store.data.settings.unit, 'kg');
  assert.equal(env.ctx.Store.data.sessions[0].items[0].sets[0].weight, '100');
});

test('CSV import of our own format converts weights from its weight_unit', async () => {
  const env = await storeEnv();
  await env.load('js/dataio.js');
  const { DataIO, Store } = env.ctx;
  Store.data.settings.unit = 'lb';
  const csv = 'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight,weight_unit,reps,distance,distance_unit,duration_seconds\n' +
    'Push,2026-03-01T18:00:00Z,2026-03-01T19:00:00Z,,Bench Press (Barbell),,,0,normal,100,kg,5,,km,\n' +
    'Push,2026-03-01T18:00:00Z,2026-03-01T19:00:00Z,,Bench Press (Barbell),,,1,normal,225,lb,5,,km,\n';
  const { sets } = DataIO.normalize(DataIO.parseCSV(csv));
  assert.deepEqual(plain(sets.map(s => s.weight)), ['220.46', '225']);
});
