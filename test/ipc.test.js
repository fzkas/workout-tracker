const test = require('node:test');
const assert = require('node:assert/strict');
const { trustedIPC } = require('../ipc.js');

test('only the app main frame may call sync and async handlers', async () => {
  const handlers = {};
  const register = (name, fn) => { handlers[name] = fn; };
  const page = 'file:///Rise%20App/index.html';
  const mainFrame = { url: page + '#/session' };
  const sender = { mainFrame, isDestroyed: () => false };
  const ipc = trustedIPC({ on: register, handle: register }, () => sender, page);
  let calls = 0;
  ipc.on('info', e => { e.returnValue = ++calls; });
  ipc.handle('save', (_e, text) => { calls++; return text; });
  const event = { sender, senderFrame: mainFrame };
  handlers.info(event);
  assert.equal(event.returnValue, 1);
  assert.equal(await handlers.save(event, 'ok'), 'ok');
  for (const bad of [{ sender: { ...sender }, senderFrame: mainFrame },
    { sender, senderFrame: { ...mainFrame } }, { sender, senderFrame: null },
    { sender: { ...sender }, senderFrame: null }, { sender, senderFrame: mainFrame, wrongURL: true }]) {
    if (bad.wrongURL) mainFrame.url = page + '.other';
    handlers.info(bad);
    assert.equal(bad.returnValue, false);
    await assert.rejects(handlers.save(bad, 'ignored'), /untrusted/i);
  }
  assert.equal(calls, 2);
});
