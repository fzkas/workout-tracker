// Static assets: the favicon is the app icon (blue, not the old green), and the Android build ships it.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers');

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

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
