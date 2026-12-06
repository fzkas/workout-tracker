// Android storage adapter (js/mobile.js) with a fake Capacitor Filesystem: a data file that exists but can't
// be read must never look like a first launch (which would let Store save empty data over it).
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv } = require('./helpers');

function setup({ files = {}, mirror, readdirFails = false, readFails = false } = {}) {
  const disk = { ...files };
  const Filesystem = {
    async readdir() { if (readdirFails) throw new Error('readdir failed'); return { files: Object.keys(disk).map(name => ({ name })) }; },
    async readFile({ path }) {
      if (readFails) throw new Error('I/O error');
      if (!(path in disk)) throw new Error('File does not exist');
      return { data: disk[path] };
    },
    async writeFile({ path, data }) { disk[path] = data; return { uri: 'file:///data/' + path }; },
  };
  const plugins = {
    Filesystem, App: { addListener() {} }, Share: {}, LocalNotifications: {}, SystemBars: { setStyle: async () => {} },
    WidgetBridge: { refresh: async () => {} },
  };
  const env = makeEnv({
    storage: mirror ? { 'workout-tracker-v1': mirror } : {},
    globals: {
      Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => false },
      capacitorExports: { registerPlugin: name => plugins[name] || {} },
      UI: { toast() {} },
    },
  });
  env.load('js/mobile.js', 'js/exercises.js', 'js/calc.js', 'js/store.js');
  env.disk = disk;
  return env;
}
const DATA = '{"version":1,"workouts":[],"sessions":[{"id":"a","name":"Phone","start":1,"end":2,"items":[]}]}';

test('reads workouts.json when it is there', async () => {
  const env = setup({ files: { 'workouts.json': DATA } });
  assert.equal(await env.ctx.desktop.load(), DATA);
});

test('first launch: no file and no localStorage copy → null', async () => {
  assert.equal(await setup().ctx.desktop.load(), null);
});

test('no file yet but an older localStorage copy → that copy', async () => {
  assert.equal(await setup({ mirror: DATA }).ctx.desktop.load(), DATA);
});

test('the file exists but reading it fails → error, not "first launch"', async () => {
  const env = setup({ files: { 'workouts.json': DATA }, readFails: true });
  await assert.rejects(env.ctx.desktop.load(), /could not open workouts\.json: I\/O error/);
});

test('if the folder can\'t be listed and reading fails too, it errs on the safe side', async () => {
  const env = setup({ readdirFails: true, readFails: true });
  await assert.rejects(env.ctx.desktop.load());
});

test('Store: a failed read blocks saving, so the file on the phone is never replaced', async () => {
  const env = setup({ files: { 'workouts.json': DATA }, readFails: true });
  const { Store } = env.ctx;
  await Store.init();
  assert.ok(Store.loadError);
  Store.save();
  await Store.flushNow();
  assert.equal(env.disk['workouts.json'], DATA);
});

test('keepAside and the safety copy are separate files in app storage', async () => {
  const env = setup({ files: { 'workouts.json': DATA } });
  const { desktop } = env.ctx;
  await desktop.keepAside('{broken');
  assert.ok(Object.keys(env.disk).some(k => /^workouts\.unreadable-\d+\.json$/.test(k)));
  assert.equal(await desktop.loadSnapshot(), null);
  await desktop.saveSnapshot('{"reason":"reset","data":{}}');
  assert.equal(await desktop.loadSnapshot(), '{"reason":"reset","data":{}}');
  assert.equal(env.disk['workouts.json'], DATA, 'the data file is untouched');
});

// Phone-only reactions to the rest timer and theme come from events (timer-started / timer-stopped /
// theme-applied); mobile.js must not replace UI.Timer.start / stop or App.applyTheme.
test('timer and theme: mobile.js listens to events instead of rewriting UI.Timer and App.applyTheme', async () => {
  const calls = [];
  const rec = name => async (...a) => { calls.push(name); return name === 'checkPermissions' ? { display: 'granted' } : undefined; };
  const plugins = {
    Filesystem: { readdir: async () => ({ files: [] }), readFile: async () => { throw new Error('File does not exist'); }, writeFile: async () => ({}) },
    App: { addListener() {} }, Share: {}, WidgetBridge: { refresh: async () => {} },
    LocalNotifications: { checkPermissions: rec('checkPermissions'), requestPermissions: rec('requestPermissions'), createChannel: rec('createChannel'), cancel: rec('cancel'), schedule: rec('schedule') },
    SystemBars: { setStyle: async o => { calls.push('setStyle:' + o.style); } },
  };
  const env = makeEnv({ globals: {
    Views: { dashboard: { title: 'Dashboard', render: () => '' } },
    Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => false },
    capacitorExports: { registerPlugin: name => plugins[name] || {} },
  } });
  env.load('js/mobile.js', 'js/exercises.js', 'js/calc.js', 'js/store.js', 'js/charts.js', 'js/ui.js', 'js/app.js');
  const { UI, App, Store } = env.ctx;
  const own = { start: UI.Timer.start, stop: UI.Timer.stop, theme: App.applyTheme };
  env.fire('document', 'DOMContentLoaded');
  assert.equal(UI.Timer.start, own.start, 'UI.Timer.start is not replaced');
  assert.equal(UI.Timer.stop, own.stop, 'UI.Timer.stop is not replaced');
  assert.equal(App.applyTheme, own.theme, 'App.applyTheme is not replaced');

  UI.Timer.start(90, 'Rest');
  await new Promise(r => setTimeout(r, 0));
  assert.ok(calls.includes('checkPermissions'), 'starting the timer asks for notification permission');
  UI.Timer.stop();
  assert.ok(calls.includes('cancel'), 'stopping the timer cancels the rest notification');

  Store.data.settings.theme = 'dark';
  App.applyTheme();
  await new Promise(r => setTimeout(r, 0));
  assert.ok(calls.includes('setStyle:DARK'), 'applying the theme sets the status bar style');
});
