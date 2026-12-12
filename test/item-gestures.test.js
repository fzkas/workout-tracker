// Routine editor and live workout (js/views/workouts.js): weight comes before reps, deleting a set has Undo,
// and exercises are reordered by holding them (no more up/down buttons).
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, plain } = require('./helpers');

const KEY = 'workout-tracker-v1';
const item = (uid, exId, group = null, sets = [{ type: 'N', weight: '60', reps: '8' }, { type: 'N', weight: '70', reps: '6' }]) =>
  ({ uid, exId, group, rest: 90, note: '', sets });
const data = () => JSON.stringify({
  version: 1, sessions: [],
  workouts: [{ id: 'w1', name: 'Push', notes: '', items: [item('a', 'bench-press-barbell', 'g'), item('b', 'overhead-press-barbell', 'g'), item('c', 'triceps-pushdown-cable')] }],
  active: { id: 's1', name: 'Live', start: 1, items: [item('a', 'bench-press-barbell'), item('b', 'overhead-press-barbell')] },
});

async function setup(hash) {
  const env = await appEnv({ storage: { [KEY]: data() }, realUI: true, files: ['js/views/workouts.js', 'js/views/session.js'] });
  env.ctx.location.hash = hash;
  env.ctx.App.render();
  return env;
}
const uids = items => items.map(it => it.uid).join();

test('routine editor: the weight column comes before reps', async () => {
  const env = await setup('#/workouts/w1');
  const html = env.view.innerHTML;
  const head = html.match(/<div class="set-row set-head">(.*?)<\/div>/)[1];
  assert.ok(head.indexOf('kg') < head.indexOf('Reps'), head);
  const row = html.slice(html.indexOf('data-in="tpl-set"') - 200);
  assert.ok(row.indexOf('data-f="weight"') < row.indexOf('data-f="reps"'), 'weight input first');
});

test('exercise headers have no up/down buttons; they are the hold-to-reorder handle', async () => {
  const env = await setup('#/workouts/w1');
  assert.doesNotMatch(env.view.innerHTML, /item-up|item-down/);
  assert.match(env.view.innerHTML, /class="item-head" data-reorder="tpl" data-i="2"/);
  assert.match((await setup('#/session')).view.innerHTML, /class="item-head" data-reorder="sess" data-i="1"/);
});

test('applyOrder moves exercises and drops superset links that no longer touch', async () => {
  const env = await setup('#/workouts/w1');
  const { ItemOps } = env.ctx;
  ItemOps.applyOrder('tpl', [0, 2, 1]); // bench, pushdown, ohp: the bench+ohp superset is split
  const items = ItemOps.ctx.tpl.get().items;
  assert.equal(uids(items), 'a,c,b');
  assert.deepEqual(plain(items.map(it => it.group)), [null, null, null]);
  ItemOps.applyOrder('tpl', [1, 0, 2]);
  assert.equal(uids(ItemOps.ctx.tpl.get().items), 'c,a,b');
});

test('applyOrder in a live workout is saved', async () => {
  const env = await setup('#/session');
  env.ctx.ItemOps.applyOrder('sess', [1, 0]);
  assert.equal(uids(JSON.parse(env.localStorage.getItem(KEY)).active.items), 'b,a');
});

test('deleting a set (swipe or ×) shows Undo, which puts it back in place', async () => {
  for (const [hash, ctx] of [['#/workouts/w1', 'tpl'], ['#/session', 'sess']]) {
    const env = await setup(hash);
    const { ItemOps } = env.ctx;
    ItemOps.removeSet(ctx, 0, 0);
    assert.deepEqual(plain(ItemOps.ctx[ctx].get().items[0].sets.map(s => s.weight)), ['70'], ctx);
    const t = env.toasts.at(-1);
    assert.equal(t.msg, 'Set deleted');
    t.opts.onAction();
    assert.deepEqual(plain(ItemOps.ctx[ctx].get().items[0].sets.map(s => s.weight)), ['60', '70'], ctx);
  }
});
