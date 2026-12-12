// Run with npm run test:browser. No preload, native storage bridge or persistent partition.
const { once } = require('node:events');
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'workout-browser-'));
app.setPath('userData', profile);
app.on('quit', () => fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }));

async function exerciseApp(width) {
  const win = new BrowserWindow({
    show: false, width, height: 844, useContentSize: true,
    webPreferences: { partition: 'browser-test-' + width, backgroundThrottling: false },
  });
  const errors = [];
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });
  const evaluate = code => win.webContents.executeJavaScript(code);
  const load = hash => win.loadFile(path.join(__dirname, '../index.html'), { hash });
  const reload = async () => {
    const loaded = once(win.webContents, 'did-finish-load');
    win.webContents.reload();
    await loaded;
  };
  const waitFor = async selector => {
    const query = JSON.stringify(selector);
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(`!!document.querySelector(${query})`)) return;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error(`Missing ${selector} on ${win.webContents.getURL()} — ${errors.join(', ')}`);
  };
  const click = async selector => {
    await waitFor(selector);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  };
  const key = 'workout-tracker-v1';
  const saved = () => evaluate(`JSON.parse(localStorage.getItem('${key}'))`);
  try {
    await load('/settings');
    await waitFor('[data-act=sample]');
    assert.equal(await evaluate('Boolean(window.desktop)'), false);
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#tabbar')).display !== 'none'"), width < 900);
    assert.ok(await evaluate("Array.from(document.querySelectorAll('link[rel=stylesheet]')).every(link => link.sheet?.cssRules.length)"));
    await click('[data-act=sample]');
    await click('[data-ok]');
    await click('[data-act=start-workout]');
    const row = '.set-row[data-i="0"][data-j="0"]';
    await waitFor(row);
    const before = (await saved()).sessions.length;
    await evaluate(`{
      const input = document.querySelector('${row} [data-f=weight]');
      input.value = '101.5';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }`);
    await click(row + ' [data-act=set-done]');
    await waitFor(row + '.done');
    assert.equal((await saved()).active.items[0].sets[0].weight, '101.5');
    await reload();
    await waitFor(row + '.done');
    assert.equal(await evaluate(`document.querySelector('${row} [data-f=weight]').value`), '101.5');
    await click('[data-act=sess-finish]');
    await click('[data-ok]');
    await waitFor('.summary-hero');
    const data = await saved();
    assert.equal(data.active, null);
    assert.equal(data.sessions.length, before + 1);
    const finished = data.sessions.at(-1);
    assert.equal(finished.items.length, 1);
    assert.equal(finished.items[0].sets.length, 1);
    await click('.btn[href^="#/history/"]');
    await waitFor('[data-act=repeat-session]');
    assert.match(await evaluate("document.querySelector('#view').innerText"), /101[.,]5/);
    assert.deepEqual(errors, []);

    const damaged = { workouts: [], sessions: [{ id: 'bad', start: 1, items: [null] }] };
    await evaluate(`localStorage.setItem('${key}', ${JSON.stringify(JSON.stringify(damaged))})`);
    await reload();
    await waitFor('[data-act=recovery-fresh]');
    assert.deepEqual(await saved(), damaged);
    console.log(`Passed workout, reload, history and recovery at ${width}px`);
  } finally {
    win.destroy();
  }
}

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  for (const width of [1280, 390]) await exerciseApp(width);
}).then(() => app.quit(), error => {
  console.error(error);
  app.exit(1);
});
