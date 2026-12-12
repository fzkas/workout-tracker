// Progress photos in backups (js/photos.js, js/dataio.js, js/views/settings.js): the backup file carries the
// images, importing it brings them back, and deleting everything removes them once no safety copy needs them.
const test = require('node:test');
const assert = require('node:assert/strict');
const { appEnv, settle, plain } = require('./helpers');

const KEY = 'workout-tracker-v1';
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const mine = () => JSON.stringify({ version: 1, workouts: [], sessions: [{ id: 's', name: 'Mine', start: 1, end: 2, items: [] }],
  photos: [{ id: 'p1', date: '2026-01-01', note: '' }] });

async function setup(opts = {}) {
  const env = await appEnv({ storage: { [KEY]: mine() }, files: ['js/dataio.js', 'js/photos.js', 'js/views/settings.js'], ...opts });
  Object.assign(env.ctx, { Blob, atob, btoa });
  env.ctx.FileReader = class { readAsText(f) { this.result = f.content; Promise.resolve().then(() => this.onload()); } };
  // the image store, in memory instead of IndexedDB
  const blobs = env.blobs = new Map();
  env.ctx.Photos.backend = {
    get: async id => blobs.get(id), put: async (id, b) => { blobs.set(id, b); }, del: async id => { blobs.delete(id); }, keys: async () => [...blobs.keys()],
  };
  blobs.set('p1', new Blob([Buffer.from('/9j/4AAQSkZJRg==', 'base64')], { type: 'image/jpeg' }));
  blobs.set('orphan', new Blob(['x'], { type: 'image/jpeg' }));
  return env;
}
const importFile = async (env, data) => {
  env.ctx.App.changes.import({ files: [{ content: JSON.stringify(data) }], value: 'x' });
  for (let i = 0; i < 8; i++) await settle();
};
const ids = env => [...env.blobs.keys()].sort().join();

test('a backup carries the images of the listed photos', async () => {
  const env = await setup();
  const b = JSON.parse(await env.ctx.DataIO.backupText());
  assert.deepEqual(Object.keys(b.photoData), ['p1'], 'only listed photos');
  assert.equal(b.photoData.p1, JPEG);
  assert.equal(b.sessions[0].name, 'Mine');
  assert.equal(env.ctx.Store.data.photoData, undefined, 'the live data is left alone');
});

test('importing a backup brings its images back; photoData is never saved in the data', async () => {
  const env = await setup();
  await importFile(env, { version: 1, workouts: [], sessions: [], photos: [{ id: 'p2', date: '2026-02-01', note: '' }],
    photoData: { p2: PNG, notListed: JPEG } });
  assert.equal(env.toasts.at(-1).msg, 'Backup imported');
  assert.equal(env.blobs.get('p2').type, 'image/png');
  assert.equal(env.blobs.has('notListed'), false);
  assert.equal(env.ctx.Store.data.photoData, undefined);
  assert.equal(JSON.parse(env.localStorage.getItem(KEY)).photoData, undefined);
  // the old photo is still kept: the safety copy (Undo) lists it; the orphan nobody lists is gone
  assert.equal(ids(env), 'p1,p2');
});

test('a backup with a damaged image is refused before anything is replaced', async () => {
  const env = await setup();
  await importFile(env, { version: 1, workouts: [], sessions: [], photos: [{ id: 'p2', date: '2026-02-01' }], photoData: { p2: 'not an image' } });
  assert.match(env.toasts.at(-1).msg, /damaged/);
  assert.equal(env.ctx.Store.data.sessions[0].name, 'Mine');
  assert.equal(env.blobs.has('p2'), false);
});

test('delete all: photos survive while Undo can bring them back, and go with the next safety copy', async () => {
  const env = await setup();
  await env.ctx.App.actions.reset();
  assert.deepEqual(plain(env.ctx.Store.data.photos), []);
  assert.ok(env.blobs.has('p1'), 'kept for Undo');
  await env.toasts.at(-1).opts.onAction(); // Undo
  assert.equal(env.ctx.Store.data.photos[0].id, 'p1');
  assert.ok(env.blobs.has('p1'));

  await env.ctx.App.actions.reset(); // delete again: the safety copy now lists p1
  await importFile(env, { version: 1, workouts: [], sessions: [] }); // a new safety copy (of the empty data) replaces it
  assert.equal(ids(env), '', 'no data or safety copy lists p1 any more');
});

test('prune deletes nothing while the saved data could not be read', async () => {
  const env = await setup({ storage: { [KEY]: '{broken' } });
  assert.ok(env.ctx.Store.loadError);
  assert.equal(await env.ctx.Photos.prune(), 0);
  assert.equal(ids(env), 'orphan,p1');
});
