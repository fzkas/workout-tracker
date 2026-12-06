// The CI workflow (.github/workflows/ci.yml) runs the same checks as `npm test` and `npm run lint`,
// on pushes to main and on pull requests, and installs nothing (the project has no runtime/test dependencies).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('./helpers');

const yml = fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const runs = [...yml.matchAll(/^\s*run:\s*(.+)$/gm)].map(m => m[1].trim());

test('CI runs the same test and lint commands as package.json', () => {
  assert.ok(runs.includes(pkg.scripts.test), `CI should run "${pkg.scripts.test}"; it runs: ${runs.join(' | ')}`);
  assert.ok(runs.includes(pkg.scripts.lint), `CI should run "${pkg.scripts.lint}"`);
});

test('CI installs nothing', () => {
  assert.ok(!runs.some(r => /\b(npm|yarn|pnpm)\s+(i|install|ci)\b/.test(r)), runs.join(' | '));
});

test('CI runs on pushes to main and on pull requests, with a pinned timezone', () => {
  assert.match(yml, /push:\s*\n\s*branches:\s*\[main\]/);
  assert.match(yml, /^\s*pull_request:/m);
  assert.match(yml, /TZ:\s*UTC/);
});
