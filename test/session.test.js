const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv, plain } = require('./helpers');

async function setup() {
  const env = await storeEnv();
  await env.load('js/session.js');
  const session = env.ctx.fromTemplate({ id: 'template', name: 'Push', items: [
    { exId: 'bench-press-barbell', rest: 90, group: 'pair', sets: [{ weight: '100', reps: '8-12' }, { type: 'D' }] },
    { exId: 'squat-barbell', rest: 60, group: 'pair', sets: [{}] },
  ] });
  env.ctx.Store.data.active = session;
  return { session, logic: env.ctx };
}

test('set completion fills targets, rejects missing reps and skips completed sets', async () => {
  const { session, logic } = await setup();
  assert.equal(logic.markSetDone(session, 1, 0), false);
  assert.equal(logic.markSetDone(session, 0, 0), true);
  assert.equal(session.items[0].sets[0].reps, '12');
  assert.deepEqual(plain(logic.nextSet(session)), { i: 0, j: 1 });
});

test('rest is skipped within a superset and before a drop set', async () => {
  const { session, logic } = await setup();
  assert.equal(logic.restSeconds(session, 0, 1), 0);
  assert.equal(logic.restSeconds(session, 1, 0), 60);
  session.items[0].group = null;
  assert.equal(logic.restSeconds(session, 0, 0), 0);
  assert.equal(logic.restSeconds(session, 0, 1), 90);
});

test('finishing keeps completed sets and removes orphaned superset groups', async () => {
  const { session, logic } = await setup();
  logic.markSetDone(session, 0, 0);
  const result = logic.finishSession(session);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].group, null);
  assert.equal(result.items[0].sets.length, 1);
  assert.equal(logic.Store.data.active, null);
  assert.equal(logic.Store.data.sessions[0], result);
  assert.equal(session.items.length, 2);
});

test('warm-ups use the bar and rounded percentages without replacing logged sets', async () => {
  const { session, logic } = await setup();
  const item = session.items[0];
  logic.addWarmups(item, 20);
  assert.deepEqual(plain(item.sets.slice(0, 4).map(set => set.tw)), ['20', '40', '60', '80']);
  const logged = item.sets[0];
  logged.done = true;
  logic.addWarmups(item, 20);
  assert.ok(item.sets.includes(logged));
});
