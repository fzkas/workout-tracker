// The CI workflow (.github/workflows/ci.yml) runs the same checks as `npm test` and `npm run lint`,
// on pushes to main and on pull requests, with an isolated Electron job for browser and restart tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers');

const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const runs = [...yml.split('\n  desktop:')[0].matchAll(/^\s*run:\s*(.+)$/gm)].map(m => m[1].trim());

test('CI runs the same test and lint commands as package.json', () => {
  assert.ok(runs.includes(pkg.scripts.test), `CI should run "${pkg.scripts.test}"; it runs: ${runs.join(' | ')}`);
  assert.ok(runs.includes(pkg.scripts.lint), `CI should run "${pkg.scripts.lint}"`);
});

test('Node test matrix installs nothing', () => {
  assert.ok(!runs.some(r => /\b(npm|yarn|pnpm)\s+(i|install|ci)\b/.test(r)), runs.join(' | '));
});

test('CI runs on pushes to main and on pull requests, with a pinned timezone', () => {
  assert.match(yml, /push:\s*\n\s*branches:\s*\[main\]/);
  assert.match(yml, /^\s*pull_request:/m);
  assert.match(yml, /TZ:\s*UTC/);
});

test('CI includes Budapest dates and a separate isolated desktop restart', () => {
  assert.match(yml, /TZ: Europe\/Budapest/);
  const desktop = yml.split('\n  desktop:')[1];
  assert.ok(desktop);
  for (const command of ['npm ci', 'npm run test:browser', 'WORKOUT_DATA_DIR', 'mktemp -d',
    'SMOKE_PHASE=write npm run smoke', 'SMOKE_PHASE=read npm run smoke']) assert.ok(desktop.includes(command), command);
});

test('release label agrees across npm, lockfile and Android', () => {
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  const gradle = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8');
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[''].version, pkg.version);
  assert.equal(gradle.match(/versionName "([^"]+)"/)[1], pkg.version);
});
