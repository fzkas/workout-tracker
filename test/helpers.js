// Test harness: runs the app's real browser scripts inside a Node `vm` sandbox with a tiny fake DOM.
// No dependencies; run with `npm test`.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

function stubElement() {
  const cls = new Set();
  return {
    innerHTML: '', textContent: '', hidden: false, value: '', dataset: {}, style: {}, offsetWidth: 0,
    classList: {
      add: (...c) => c.forEach(x => cls.add(x)),
      remove: (...c) => c.forEach(x => cls.delete(x)),
      toggle: (c, on) => ((on === undefined ? !cls.has(c) : on) ? cls.add(c) : cls.delete(c)),
      contains: c => cls.has(c),
    },
    appendChild: c => c, remove() {}, addEventListener() {}, removeEventListener() {},
    setAttribute() {}, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [],
    closest: () => null, focus() {}, blur() {}, click() {}, scrollIntoView() {},
  };
}

/**
 * A fresh sandbox. Options:
 *   storage: initial localStorage contents {key: text}
 *   globals: extra globals (e.g. a fake `desktop` adapter, or stubs for UI / App)
 */
function makeEnv({ storage = {}, globals = {} } = {}) {
  const listeners = { window: {}, document: {} };
  const adder = bag => (type, fn) => (bag[type] = bag[type] || []).push(fn);
  const els = {};
  const document = {
    hidden: false, title: '', activeElement: null,
    documentElement: stubElement(), body: stubElement(),
    getElementById: id => els[id] || (els[id] = stubElement()),
    createElement: () => stubElement(),
    createTextNode: t => ({ textContent: t }),
    querySelector: () => null, querySelectorAll: () => [],
    addEventListener: adder(listeners.document), removeEventListener() {},
    dispatchEvent: e => { (listeners.document[e.type] || []).slice().forEach(fn => fn(e)); return true; },
  };
  const mem = new Map(Object.entries(storage));
  const localStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
    keys: () => [...mem.keys()],
  };
  const ctx = {
    // the app logs the errors these tests provoke on purpose; TEST_VERBOSE=1 shows them
    console: process.env.TEST_VERBOSE ? console : { ...console, error() {}, warn() {} },
    // look the timer functions up at call time, so node:test's mock timers apply
    setTimeout: (...a) => setTimeout(...a), clearTimeout: (...a) => clearTimeout(...a),
    setInterval: () => 0, clearInterval() {},
    document, localStorage,
    location: { hash: '', reload() {} }, history: { back() {} },
    scrollY: 0, scrollTo() {}, navigator: {}, CSS: { escape: s => s },
    matchMedia: () => ({ matches: false }), requestAnimationFrame: fn => fn(),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    addEventListener: adder(listeners.window), removeEventListener() {},
    dispatchEvent: e => { (listeners.window[e.type] || []).slice().forEach(fn => fn(e)); return true; },
    CustomEvent: class CustomEvent { constructor(type, o = {}) { this.type = type; this.detail = o.detail == null ? null : o.detail; } },
    ...globals,
  };
  ctx.window = ctx;
  vm.createContext(ctx);

  // Real ES modules, with a separate graph for each simulated window. Tests can
  // inspect exports through ctx without adding them to the window seen by app code.
  const modules = new Map(), bindings = {};
  function getModule(file, source) {
    if (!modules.has(file)) {
      const code = source ?? fs.readFileSync(path.join(ROOT, file), 'utf8');
      modules.set(file, new vm.SourceTextModule(code, { context: ctx, identifier: file }));
    }
    return modules.get(file);
  }
  function link(specifier, parent) {
    return getModule(path.posix.join(path.posix.dirname(parent.identifier), specifier));
  }
  return {
    ctx: new Proxy(ctx, { get: (target, key) => key in bindings ? bindings[key] : target[key] }),
    document, localStorage, els,
    async load(...files) {
      for (const file of files) {
        const mod = getModule(file);
        if (mod.status === 'unlinked') await mod.link(link);
        if (mod.status !== 'evaluated') await mod.evaluate();
      }
      for (const mod of modules.values()) Object.assign(bindings, mod.namespace);
    },
    getModule,
    /** Call the listeners registered with window.addEventListener / document.addEventListener. */
    fire(target, type, event = {}) {
      return (listeners[target][type] || []).map(fn => fn(event));
    },
    listeners,
  };
}

/** The data layer: exercise library + Store/H, in browser (localStorage) mode unless `desktop` is given. */
async function storeEnv({ storage, desktop, toasts = [] } = {}) {
  const globals = {};
  if (desktop) globals.desktop = desktop;
  const env = makeEnv({ storage, globals });
  await env.load('js/exercises.js', 'js/calc.js', 'js/store.js');
  // start up like the app does (builds the exercise index); desktop tests call `await Store.init()` themselves
  if (!desktop) env.ctx.Store.load();
  env.document.addEventListener('storage-warning', e => toasts.push(e.detail));
  env.toasts = toasts;
  return env;
}

/**
 * The app shell on top of the data layer: exercises, store, app.js, plus `files` (e.g. dataio.js, a view).
 * UI is a stub that records toasts {msg, opts} and answers confirm() with `confirm` (true / false / function).
 * With `realUI`, the real js/ui.js (+ charts.js) is loaded and only toast / confirm / Timer are replaced.
 */
async function appEnv({ storage, desktop, confirm = true, views = {}, files = [], realUI = false } = {}) {
  const toasts = [], asked = [];
  const fakes = {
    toast: (msg, opts = {}) => toasts.push({ msg, opts }),
    confirm: async (msg, opts) => { asked.push(msg); return typeof confirm === 'function' ? confirm(msg, opts) : confirm; },
    Timer: { stop() {}, start() {} },
  };
  const UI = { icon: () => '<svg></svg>', haptic() {}, sound() {}, ...fakes };
  const env = makeEnv({ storage, globals: desktop ? { desktop } : {} });
  await env.load('js/ui.js');
  Object.assign(env.ctx.UI, realUI ? fakes : UI);
  await env.load('js/app.js');
  Object.assign(env.ctx.Views, { dashboard: { title: 'Dashboard', render: () => '<p>dashboard ok</p>' }, ...views });
  await env.load(...files);
  if (!desktop) env.ctx.Store.load();
  Object.assign(env, { toasts, asked, view: env.document.getElementById('view') });
  return env;
}

/** Copy a value out of the sandbox, so deepStrictEqual doesn't trip over the sandbox's own Object/Array. */
const plain = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** Let pending promises and 0 ms timers run. */
const settle = () => new Promise(r => setTimeout(r, 0));

const HOUR = 36e5, DAY = 24 * HOUR;

module.exports = { makeEnv, storeEnv, appEnv, plain, settle, stubElement, HOUR, DAY, ROOT };
