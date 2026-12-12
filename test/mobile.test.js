// Android storage adapter (js/mobile.js) with a fake Capacitor Filesystem: a data file that exists but can't
// be read must never look like a first launch (which would let Store save empty data over it).
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEnv, plain } = require('./helpers');

// `crashOn`: writing to that path stops half-way (the app is killed mid-write): half the text lands, then it throws.
async function setup({ files = {}, mirror, readdirFails = false, readFails = false, crashOn = null } = {}) {
  const disk = { ...files };
  const Filesystem = {
    async readdir() { if (readdirFails) throw new Error('readdir failed'); return { files: Object.keys(disk).map(name => ({ name })) }; },
    async readFile({ path }) {
      if (readFails) throw new Error('I/O error');
      if (!(path in disk)) throw new Error('File does not exist');
      return { data: disk[path] };
    },
    async writeFile({ path, data }) {
      if (path === crashOn) { disk[path] = data.slice(0, data.length >> 1); throw new Error('killed'); }
      disk[path] = data;
      return { uri: 'file:///data/' + path };
    },
    // like Capacitor on Android: the old file is deleted first, then the new one is renamed into place
    async rename({ from, to }) {
      if (!(from in disk)) throw new Error('File does not exist');
      delete disk[to];
      disk[to] = disk[from];
      delete disk[from];
    },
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
    },
  });
  await env.load('js/android.js');
  env.disk = disk;
  return env;
}
const DATA = '{"version":1,"workouts":[],"sessions":[{"id":"a","name":"Phone","start":1,"end":2,"items":[]}]}';

test('Android entry installs file storage and updates before the first render', async () => {
  const { ctx } = await setup({ files: { 'workouts.json': DATA } });
  assert.equal(ctx.Store.desktop.platform, 'android');
  assert.equal(typeof ctx.integrations.OTA.check, 'function');
  assert.equal(typeof ctx.Views.session.completeSet, 'function');
  await ctx.Store.init();
  assert.equal(ctx.Store.data.sessions[0].name, 'Phone');
});

test('reads workouts.json when it is there', async () => {
  const env = await setup({ files: { 'workouts.json': DATA } });
  assert.equal(await env.ctx.Store.desktop.load(), DATA);
});

test('first launch: no file and no localStorage copy → null', async () => {
  assert.equal(await (await setup()).ctx.Store.desktop.load(), null);
});

test('no file yet but an older localStorage copy → that copy', async () => {
  assert.equal(await (await setup({ mirror: DATA })).ctx.Store.desktop.load(), DATA);
});

test('the file exists but reading it fails → error, not "first launch"', async () => {
  const env = await setup({ files: { 'workouts.json': DATA }, readFails: true });
  await assert.rejects(env.ctx.Store.desktop.load(), /could not open workouts\.json: I\/O error/);
});

test('if the folder can\'t be listed and reading fails too, it errs on the safe side', async () => {
  const env = await setup({ readdirFails: true, readFails: true });
  await assert.rejects(env.ctx.Store.desktop.load());
});

test('Store: a failed read blocks saving, so the file on the phone is never replaced', async () => {
  const env = await setup({ files: { 'workouts.json': DATA }, readFails: true });
  const { Store } = env.ctx;
  await Store.init();
  assert.ok(Store.loadError);
  Store.save();
  await Store.flushNow();
  assert.equal(env.disk['workouts.json'], DATA);
});

test('keepAside and the safety copy are separate files in app storage', async () => {
  const env = await setup({ files: { 'workouts.json': DATA } });
  const { desktop } = env.ctx.Store;
  await desktop.keepAside('{broken');
  assert.ok(Object.keys(env.disk).some(k => /^workouts\.unreadable-\d+\.json$/.test(k)));
  assert.equal(await desktop.loadSnapshot(), null);
  await desktop.saveSnapshot('{"reason":"reset","data":{}}');
  assert.equal(await desktop.loadSnapshot(), '{"reason":"reset","data":{}}');
  assert.equal(env.disk['workouts.json'], DATA, 'the data file is untouched');
});

/* ---------- crash-safe saving ---------- */
const NEW = '{"version":1,"workouts":[],"sessions":[]}';

test('saving goes through a temporary file: killed mid-write, workouts.json is still the old, whole file', async () => {
  const env = await setup({ files: { 'workouts.json': DATA }, crashOn: 'workouts.json.tmp' });
  await assert.rejects(env.ctx.Store.desktop.save(NEW));
  assert.equal(env.disk['workouts.json'], DATA);
});

test('a finished save replaces workouts.json and leaves no temporary file', async () => {
  const env = await setup({ files: { 'workouts.json': DATA } });
  await env.ctx.Store.desktop.save(NEW);
  assert.equal(env.disk['workouts.json'], NEW);
  assert.ok(!('workouts.json.tmp' in env.disk));
});

test('killed after the old file was deleted but before the rename: the finished temporary file is loaded', async () => {
  const env = await setup({ files: { 'workouts.json.tmp': DATA }, mirror: NEW });
  assert.equal(await env.ctx.Store.desktop.load(), DATA);
});

test('the safety copy and the last-good copy are written through a temporary file too', async () => {
  const env = await setup({ files: { 'workouts.json': DATA, 'workouts.before-change.json': 'old', 'workouts.bak.json': DATA }, crashOn: 'workouts.before-change.json.tmp' });
  await assert.rejects(env.ctx.Store.desktop.saveSnapshot(NEW));
  assert.equal(env.disk['workouts.before-change.json'], 'old');
  const env2 = await setup({ files: { 'workouts.json': DATA, 'workouts.bak.json': DATA }, crashOn: 'workouts.bak.json.tmp' });
  await assert.rejects(env2.ctx.Store.desktop.saveBackup(NEW));
  assert.equal(env2.disk['workouts.bak.json'], DATA);
});

/* ---------- last-good copy and recovery ---------- */
test('Store: data that loads fine is kept as workouts.bak.json', async () => {
  const env = await setup({ files: { 'workouts.json': DATA } });
  await env.ctx.Store.init();
  await env.ctx.Store.flushNow();
  await new Promise(r => setTimeout(r, 0));
  assert.equal(env.disk['workouts.bak.json'], DATA);
});

test('Store: damaged data never replaces workouts.bak.json', async () => {
  const env = await setup({ files: { 'workouts.json': DATA.slice(0, 40), 'workouts.bak.json': DATA } });
  await env.ctx.Store.init();
  await new Promise(r => setTimeout(r, 0));
  assert.ok(env.ctx.Store.loadError);
  assert.equal(env.disk['workouts.bak.json'], DATA);
});

test('Store: a cut-off workouts.json offers the app-memory copy and workouts.bak.json on the recovery screen', async () => {
  const two = '{"version":1,"workouts":[],"sessions":[{"id":"a","start":1,"end":2,"items":[]},{"id":"b","start":3,"end":4,"items":[]}]}';
  const env = await setup({ files: { 'workouts.json': two.slice(0, 50), 'workouts.bak.json': DATA }, mirror: two });
  await env.ctx.Store.init();
  const b = env.ctx.Store.loadError.backups;
  assert.deepEqual(plain(b.map(x => [x.kind, x.sessions])), [['memory', 2], ['bak', 1]]);
  assert.equal(b[0].text, two);
});

test('Store: copies that are damaged too, or the same as the unreadable data, are not offered', async () => {
  const env = await setup({ files: { 'workouts.json': '{"cut', 'workouts.bak.json': '{"also cut' }, mirror: '{"cut' });
  await env.ctx.Store.init();
  assert.deepEqual(env.ctx.Store.loadError.backups.length, 0);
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
    Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => false },
    capacitorExports: { registerPlugin: name => plugins[name] || {} },
  } });
  await env.load('js/mobile.js', 'js/views/dashboard.js');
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

test('empty Android file offers mirror through recovery', async () => {
  const { ctx: { Store } } = await setup({ files: { 'workouts.json': '' }, mirror: DATA });
  await Store.init();
  assert.equal(Store.loadError?.backups[0].text, DATA);
});

test('failed Android write blocks rollback before switching WebView', async () => {
  const { ctx } = await setup({ crashOn: 'workouts.json.tmp' });
  ctx.Store.save();
  assert.equal(await ctx.integrations.OTA.resetToBuiltIn(), false);
});

test('failed snapshot reads are distinct from absent snapshots', async () => {
  const env = await setup({ files: { 'workouts.before-change.json': DATA }, readFails: true });
  await assert.rejects(env.ctx.Store.loadSnapshot(), /I\/O/);
  assert.equal(await (await setup()).ctx.Store.loadSnapshot(), null);
});
