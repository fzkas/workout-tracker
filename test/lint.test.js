// The zero-dependency linter (scripts/lint.js): each rule catches its problem, and the repo itself is clean.
const test = require('node:test');
const assert = require('node:assert/strict');
const { lintText, lintRepo, usedHandlers } = require('../scripts/lint.js');

const rules = (name, text) => lintText(name, text).map(p => `${p.line}:${p.rule}`);

test('syntax errors are reported', () => {
  assert.deepEqual(rules('js/x.js', '(function () {\n  const a = ;\n})();\n'), ['2:syntax']);
});

test('debugger and console.log (app code only) are reported', () => {
  assert.deepEqual(rules('js/x.js', '(function () {\n  debugger;\n  console.log(1);\n  console.error(2);\n})();\n'), ['2:debugger', '3:console-log']);
  assert.deepEqual(rules('scripts/x.js', 'console.log(1);\n'), [], 'scripts may print');
  assert.deepEqual(rules('js/x.js', "(function () {\n  const s = 'no debugger here';\n})();\n"), [], 'inside a string is fine');
});

test('trailing whitespace and tab indentation are reported', () => {
  assert.deepEqual(rules('css/x.css', 'a { color: red; } \n\tb {}\n'), ['1:whitespace', '2:whitespace']);
});

test('module bindings are private, explicit window leaks are reported', () => {
  assert.deepEqual(rules('js/views/x.js', 'export const ok = 1;\nwindow.leak = ok;\n'), ['2:global-leak']);
  assert.deepEqual(rules('main.js', 'const fs = require("node:fs");\n'), [], 'node files are modules');
});

test('handler names are collected from markup and selectors, not from ${...}', () => {
  const u = usedHandlers([['js/a.js', '<b data-act="save" data-ch="pick"> <i data-act="${x}"> q("[data-in=note]")']]);
  assert.deepEqual([...u.act.keys()], ['save']);
  assert.deepEqual([...u.ch.keys()], ['pick']);
  assert.deepEqual([...u.in.keys()], ['note']);
});

test('the repo passes lint', async () => {
  const problems = (await lintRepo()).map(p => `${p.file}:${p.line} ${p.rule} ${p.msg}`);
  assert.deepEqual(problems, []);
});
