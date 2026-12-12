// Saving and the math are separate files: js/calc.js (the H helpers) works without js/store.js and never saves;
// js/store.js (schema, loading, saving) adds nothing to H but checkSetting.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeEnv, ROOT } = require('./helpers');

test('calc.js works on any Store.data without store.js loaded', async () => {
  const env = makeEnv();
  await env.load('js/exercises.js', 'js/calc.js');
  const { H } = env.ctx;
  env.ctx.Store.data = { customExercises: [], measurements: [], settings: { unit: 'kg' },
    sessions: [] };
  H.rebuildExIndex();
  const sess = { start: 0, end: 3600e3, items: [{ exId: 'bench-press-barbell', sets: [
    { type: 'N', weight: '100', reps: '5', done: true }, { type: 'W', weight: '50', reps: '10', done: true }, { type: 'N', weight: '100', reps: '5', done: false }] }] };
  const st = H.sessionStats(sess);
  assert.equal(st.sets, 1, 'one working set done');
  assert.equal(st.reps, 15);
  assert.equal(st.duration, 3600);
  assert.equal(env.ctx.Store.save, undefined, 'nothing to save with, and nothing tried');
});

test('store.js only adds checkSetting to H', async () => {
  const env = makeEnv();
  await env.load('js/exercises.js', 'js/calc.js');
  const before = new Set(Object.keys(env.ctx.H));
  await env.load('js/store.js');
  assert.deepEqual(Object.keys(env.ctx.H).filter(k => !before.has(k)), ['checkSetting']);
});

test('calc.js has no saving code', () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/calc.js'), 'utf8');
  assert.doesNotMatch(src, /localStorage|Store\.save\(|desktop\.|saveSnapshot/);
});
