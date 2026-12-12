// Static assets: the favicon is the app icon (blue, not the old green), and the Android build ships it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers');

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('desktop, browser and Android share the Rise name and logo', () => {
  assert.equal(JSON.parse(read('package.json')).productName, 'Rise');
  assert.equal(JSON.parse(read('capacitor.config.json')).appName, 'Rise');
  assert.ok(read('android/app/src/main/res/values/strings.xml').includes('name="app_name">Rise<'));
  assert.ok(read('index.html').includes('<title>Rise</title>'));
  assert.ok(read('js/app.js').includes('<img src="icon.svg"'));
  assert.ok(read('main.js').includes("path.join(app.getPath('appData'), 'Workout Tracker')"));
});

test('the favicon is the app icon, and every icon file it names exists', () => {
  const html = read('index.html');
  const icons = [...html.matchAll(/<link rel="icon" href="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(icons, ['icon.svg', 'icon.png']);
  icons.forEach(f => assert.ok(fs.existsSync(path.join(ROOT, f)), f));
});

test('no leftover green from the old theme in index.html or the icon', () => {
  for (const f of ['index.html', 'icon.svg']) assert.doesNotMatch(read(f).toLowerCase(), /22c55e|16a34a|%2322c55e/, f);
});

test('the Android build copies both icon files', () => {
  const build = read('scripts/build-www.js');
  for (const f of ['icon.png', 'icon.svg']) assert.match(build, new RegExp(`'${f.replace('.', '\\.')}'`), f);
});

test('the browser entry registers the views without leaking app globals', async () => {
  const { makeEnv } = require('./helpers');
  const env = makeEnv();
  const scripts = [...read('index.html').matchAll(/<script [^>]*src="([^"]+)"/g)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][0], /type="module"/);
  await env.load(scripts[0][1]);
  await Promise.all(env.fire('document', 'DOMContentLoaded'));
  assert.match(env.document.getElementById('view').innerHTML, /cal-day/);
  for (const name of ['App', 'Views', 'Store', 'H', 'UI', 'DataIO', 'ItemOps', 'Sample']) {
    assert.ok(env.ctx[name], name);
    assert.equal(env.ctx.window[name], undefined, name);
  }
});

test('all stylesheets ship in cascade order with accessibility overrides last', () => {
  const links = [...read('index.html').matchAll(/<link rel="stylesheet" href="css\/([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual([...links].sort(), fs.readdirSync(path.join(ROOT, 'css')).filter(name => name.endsWith('.css')).sort());
  assert.equal(links.at(-1), 'accessibility.css');
  assert.ok(links.indexOf('glass.css') > links.indexOf('theme.css'));
});
