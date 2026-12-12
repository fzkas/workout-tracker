// Dialog keyboard behaviour (UI.modal in js/ui.js): focus moves in and comes back, Tab stays inside,
// Enter presses the OK button, Escape closes only the top dialog. The sandbox has no HTML parser, so each
// dialog gets hand-made fake elements.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv } = require('./helpers');

async function setup() {
  const env = await appEnv({ realUI: true });
  const { ctx, document } = env;
  const el = (name, extra = {}) => {
    const e = {
      name, isConnected: true, offsetParent: {}, hidden: false, disabled: false, clicks: 0,
      focus() { document.activeElement = e; }, click() { e.clicks++; },
      closest: sel => (extra.tag && sel.split(',').some(s => s.trim().startsWith(extra.tag)) ? e : null),
      ...extra,
    };
    return e;
  };
  /** Next modal(): its wrap returns these elements. */
  env.nextDialog = () => {
    const d = { dlg: el('dialog'), close: el('close', { tag: 'button' }), field: el('field', { tag: 'input' }), ok: el('ok', { tag: 'button' }) };
    const list = [d.close, d.field, d.ok];
    const wrap = {
      className: '', innerHTML: '', classList: { add() {}, remove() {} }, addEventListener() {}, removed: false,
      remove() { wrap.removed = true; },
      querySelector: s => (s === '.modal' ? d.dlg : s === '[data-ok]' ? d.ok : null),
      querySelectorAll: () => list,
      contains: x => x === d.dlg || list.includes(x),
    };
    d.wrap = wrap;
    const orig = document.createElement;
    document.createElement = () => { document.createElement = orig; return wrap; };
    return d;
  };
  env.key = (key, target, extra = {}) => {
    const e = { key, target: target || document.activeElement, shiftKey: false, prevented: false, preventDefault() { e.prevented = true; }, ...extra };
    ctx.UI._modal.onModalKey(e);
    return e;
  };
  return env;
}

test('opening a dialog moves focus into it; closing gives it back', async () => {
  const env = await setup();
  const opener = { isConnected: true, focus() { env.document.activeElement = opener; } };
  env.document.activeElement = opener;
  const d = env.nextDialog();
  const m = env.ctx.UI.modal({ title: 'Hi', body: '' });
  assert.equal(env.document.activeElement, d.dlg);
  m.close();
  assert.equal(env.document.activeElement, opener);
  assert.ok(d.wrap.removed);
});

test('Tab and Shift+Tab stay inside the dialog', async () => {
  const env = await setup();
  const d = env.nextDialog();
  env.ctx.UI.modal({ title: 'Hi', body: '' });
  d.ok.focus();
  assert.ok(env.key('Tab').prevented);
  assert.equal(env.document.activeElement, d.close, 'last → first');
  assert.ok(env.key('Tab', null, { shiftKey: true }).prevented);
  assert.equal(env.document.activeElement, d.ok, 'first → last');
  d.close.focus();
  assert.equal(env.key('Tab').prevented, false, 'in the middle the browser moves focus');
  env.document.activeElement = { outside: true };
  env.key('Tab');
  assert.equal(env.document.activeElement, d.close, 'focus outside comes back in');
});

test('Enter presses OK, but not on a button or when OK is disabled', async () => {
  const env = await setup();
  const d = env.nextDialog();
  env.ctx.UI.modal({ title: 'Hi', body: '' });
  env.key('Enter', d.dlg);
  env.key('Enter', d.field);
  assert.equal(d.ok.clicks, 2);
  env.key('Enter', d.close);
  assert.equal(d.ok.clicks, 2, 'a focused button handles Enter itself');
  d.ok.disabled = true;
  env.key('Enter', d.field);
  assert.equal(d.ok.clicks, 2);
});

test('Escape closes only the top dialog and focus goes back into the one below', async () => {
  const env = await setup();
  const a = env.nextDialog();
  let closedA = 0, closedB = 0;
  env.ctx.UI.modal({ title: 'A', body: '', onClose: () => closedA++ });
  a.field.focus();
  const b = env.nextDialog();
  env.ctx.UI.modal({ title: 'B', body: '', onClose: () => closedB++ });
  env.key('Escape');
  assert.deepEqual([closedA, closedB], [0, 1]);
  assert.ok(b.wrap.removed && !a.wrap.removed);
  assert.equal(env.document.activeElement, a.field);
  env.key('Escape');
  assert.equal(closedA, 1);
  assert.equal(env.ctx.UI._modal.stack.length, 0);
});
