// Zero-dependency lint: `npm run lint` (also run by the tests). Prints `file:line  rule  message`, exits 1 on problems.
// Rules:
//   syntax        every JS file parses
//   debugger      no `debugger` statements
//   console-log   no console.log in app code (js/); console.warn / console.error are fine
//   whitespace    no trailing whitespace, no tab indentation (JS, CSS, HTML)
//   global-leak   app modules must not publish bindings on window
//   handler       every literal data-act / data-ch / data-in in the markup has an App handler, and every handler is used
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const rel = f => path.relative(ROOT, f).split(path.sep).join('/');
const list = (dir, ext) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []).flatMap(d =>
  d.isDirectory() ? list(path.join(dir, d.name), ext) : ext.some(e => d.name.endsWith(e)) ? [path.join(dir, d.name)] : []);

function files() {
  const top = ['main.js', 'ipc.js', 'preload.js', 'datafile.js', 'smoke.js', 'index.html'].map(f => path.join(ROOT, f)).filter(fs.existsSync);
  return [...top, ...list(path.join(ROOT, 'js'), ['.js']), ...list(path.join(ROOT, 'css'), ['.css']),
    ...list(path.join(ROOT, 'scripts'), ['.js']), ...list(path.join(ROOT, 'test'), ['.js'])];
}

/** Problems in one file's text: [{line, rule, msg}]. `name` is the repo-relative path (decides which rules apply). */
function lintText(name, text) {
  const out = [];
  const add = (line, rule, msg) => out.push({ file: name, line, rule, msg });
  const isJS = name.endsWith('.js'), app = /^js\//.test(name);
  if (isJS) {
    try {
      if (app) new vm.SourceTextModule(text, { identifier: name });
      else new vm.Script(text, { filename: name });
    } catch (e) {
      // SourceTextModule omits line numbers. Recover the location for ordinary
      // syntax errors while retaining the module parser's diagnostic.
      let diagnostic = e;
      if (app) {
        try { new vm.Script(text, { filename: name }); }
        catch (err) { if (err.message === e.message) diagnostic = err; }
      }
      const m = /:(\d+)/.exec(String(diagnostic.stack).split('\n')[0]);
      add(m ? +m[1] : 1, 'syntax', e.message);
    }
  }
  text.split('\n').forEach((l, i) => {
    const n = i + 1;
    if (/[ \t]+$/.test(l)) add(n, 'whitespace', 'trailing whitespace');
    if (/^\t/.test(l)) add(n, 'whitespace', 'tab indentation');
    if (!isJS) return;
    const code = l.replace(/\/\/.*$/, '');
    if (/(^|[^\w.$])debugger\s*;?/.test(code) && !/['"`].*debugger.*['"`]/.test(code)) add(n, 'debugger', 'debugger statement');
    if (app && /\bconsole\.log\(/.test(code)) add(n, 'console-log', 'console.log in app code (use console.warn / console.error, or remove it)');
    if (app && /\bwindow\.\w+\s*=(?!=)/.test(code)) add(n, 'global-leak', 'export module bindings instead of writing to window');
  });
  return out;
}

/** Literal data-act / data-ch / data-in values used in markup, with where they are: {act: Map(name → loc), ch, in}. */
function usedHandlers(texts) {
  const used = { act: new Map(), ch: new Map(), in: new Map() };
  for (const [name, text] of texts) {
    text.split('\n').forEach((l, i) => {
      for (const m of l.matchAll(/data-(act|ch|in)=["']([^"'$]+)["']/g)) if (!used[m[1]].has(m[2])) used[m[1]].set(m[2], `${name}:${i + 1}`);
      // values set from code: el.dataset.act = 'x', or selectors like [data-act=x]
      for (const m of l.matchAll(/\[data-(act|ch|in)=["']?([\w-]+)["']?\]/g)) if (!used[m[1]].has(m[2])) used[m[1]].set(m[2], `${name}:${i + 1}`);
    });
  }
  return used;
}

/** The handlers the app registers, read by running the real app scripts in the test sandbox. */
async function registeredHandlers() {
  const { makeEnv } = require(path.join(ROOT, 'test/helpers.js'));
  const env = makeEnv();
  await env.load('js/start.js');
  const { App } = env.ctx;
  return { act: Object.keys(App.actions), ch: Object.keys(App.changes), in: Object.keys(App.inputs) };
}

// Handlers allowed to look unused: names built at run time (data-act="${...}"), and known leftovers waiting
// to be removed (go, more-menu: old navigation; plates-item: the removed Plates button; sess-rir: RIR tracking).
const DYNAMIC = new Set(['act:go', 'act:more-menu', 'act:plates-item', 'ch:sess-rir']);

async function lintHandlers(texts) {
  const out = [];
  const used = usedHandlers(texts), reg = await registeredHandlers();
  for (const kind of ['act', 'ch', 'in']) {
    const have = new Set(reg[kind]);
    for (const [name, loc] of used[kind]) {
      if (!have.has(name)) { const [file, line] = loc.split(':'); out.push({ file, line: +line, rule: 'handler', msg: `data-${kind}="${name}" has no handler` }); }
    }
    for (const name of reg[kind]) {
      if (!used[kind].has(name) && !DYNAMIC.has(`${kind}:${name}`)) out.push({ file: '(app)', line: 0, rule: 'handler', msg: `${kind} handler "${name}" is never used in the markup` });
    }
  }
  return out;
}

async function lintRepo() {
  const texts = files().map(f => [rel(f), fs.readFileSync(f, 'utf8')]);
  const problems = texts.flatMap(([n, t]) => lintText(n, t));
  const markup = texts.filter(([n]) => n === 'index.html' || /^js\//.test(n) || n === 'main.js');
  if (problems.some(p => p.rule === 'syntax')) return problems;
  return problems.concat(await lintHandlers(markup));
}

if (require.main === module) lintRepo().then(problems => {
  for (const p of problems) console.log(`${p.file}:${p.line}  ${p.rule}  ${p.msg}`);
  console.log(problems.length ? `\n${problems.length} problem${problems.length === 1 ? '' : 's'}` : 'lint: no problems');
  process.exitCode = problems.length ? 1 : 0;
});

module.exports = { lintText, lintRepo, usedHandlers };
