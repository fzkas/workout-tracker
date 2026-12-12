// Ticking a set in a live workout (js/views/session.js, set-done) redraws only the cards of that exercise and the
// session bar's stats, not the whole page; if those elements can't be found it falls back to a full redraw.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, stubElement } = require('./helpers');

const set = uid => ({ uid, type: 'N', weight: '100', reps: '5', time: '', dist: '', rir: '', done: false, tw: '', tr: '', tt: '', td: '', trir: '' });
const item = (uid, exId) => ({ uid, exId, group: null, rest: 0, note: '', sets: [set(uid + 'a'), set(uid + 'b')] });
const data = JSON.stringify({
  version: 1, workouts: [], sessions: [],
  active: { id: 's1', name: 'Push', start: Date.now(), end: null, notes: '', items: [
    item('i0', 'bench-press-barbell'), item('i1', 'squat-barbell'), item('i2', 'bench-press-barbell'),
  ] },
});

async function setup({ findParts = true } = {}) {
  const env = await appEnv({ storage: { 'workout-tracker-v1': data }, realUI: true, files: ['js/views/workouts.js', 'js/views/session.js'] });
  env.ctx.location.hash = '#/session';
  env.ctx.App.render();
  // the fake DOM has no parser: hand out one stub per selector and record what gets written to it
  const parts = {};
  env.view.querySelector = sel => (findParts ? (parts[sel] = parts[sel] || stubElement()) : null);
  env.parts = parts;
  env.view.innerHTML = 'WHOLE PAGE';
  env.tick = (i, j) => env.ctx.App.actions['set-done']({ dataset: { i: String(i), j: String(j) }, closest: () => null });
  return env;
}

test('ticking a set redraws that exercise\'s cards and the stats, not the page', async () => {
  const env = await setup();
  env.tick(0, 0);
  assert.equal(env.view.innerHTML, 'WHOLE PAGE', 'page not redrawn');
  const card0 = env.parts['.item-card[data-item="0"]'], card2 = env.parts['.item-card[data-item="2"]'];
  assert.match(card0.outerHTML, /class="set-row t-N done/, 'ticked set shows as done');
  assert.match(card0.outerHTML, /data-item="0"/);
  assert.match(card2.outerHTML, /data-item="2"/, 'same exercise further down redrawn too (PR flags)');
  assert.equal(env.parts['.item-card[data-item="1"]'], undefined, 'other exercise left alone');
  assert.match(env.parts['.session-bar .sb-stats'].innerHTML, /data-live="sets">1</);
  assert.equal(env.ctx.Store.data.active.items[0].sets[0].done, true);
});

test('unticking redraws the same way', async () => {
  const env = await setup();
  env.tick(0, 0);
  env.tick(0, 0);
  assert.equal(env.view.innerHTML, 'WHOLE PAGE');
  assert.doesNotMatch(env.parts['.item-card[data-item="0"]'].outerHTML, /class="set-row t-N done/);
  assert.match(env.parts['.session-bar .sb-stats'].innerHTML, /data-live="sets">0</);
});

test('when the cards are not on the page, the whole page is redrawn', async () => {
  const env = await setup({ findParts: false });
  env.tick(1, 0);
  assert.notEqual(env.view.innerHTML, 'WHOLE PAGE');
  assert.match(env.view.innerHTML, /class="set-row t-N done/);
});
