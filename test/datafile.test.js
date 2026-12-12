// The desktop app's data files (datafile.js), against a real temporary folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const DataFile = require('../datafile.js');

function tmpDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-datafile-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8');

test('no file yet → null (first launch)', t => {
  assert.equal(DataFile.loadData(tmpDir(t)), null);
});

test('desktop backup is rotated explicitly after validation', t => {
  const dir = tmpDir(t);
  fs.writeFileSync(path.join(dir, 'workouts.json'), '{"sessions":[]}');
  assert.equal(DataFile.loadData(dir), '{"sessions":[]}');
  assert.deepEqual(DataFile.loadBackups(dir), []);
  DataFile.saveBackup(dir, DataFile.loadData(dir));
  assert.equal(read(dir, 'workouts.bak.json'), '{"sessions":[]}');
});

test('a damaged file is returned as is, left in place, and does not replace the backup', t => {
  const dir = tmpDir(t);
  fs.writeFileSync(path.join(dir, 'workouts.bak.json'), '{"good":true}');
  fs.writeFileSync(path.join(dir, 'workouts.json'), '{"sessions":[');
  assert.equal(DataFile.loadData(dir), '{"sessions":[');
  assert.equal(read(dir, 'workouts.json'), '{"sessions":[', 'still there');
  assert.equal(read(dir, 'workouts.bak.json'), '{"good":true}', 'last good copy kept');
});

test('a read error other than "missing" throws instead of looking like a first launch', t => {
  const dir = tmpDir(t);
  fs.mkdirSync(path.join(dir, 'workouts.json')); // a folder where the file should be: EISDIR
  assert.throws(() => DataFile.loadData(dir), /EISDIR/);
});

test('saveData only writes valid JSON, atomically', t => {
  const dir = tmpDir(t);
  DataFile.saveData(dir, '{"a":1}');
  assert.equal(read(dir, 'workouts.json'), '{"a":1}');
  assert.throws(() => DataFile.saveData(dir, '{"a":'));
  assert.equal(read(dir, 'workouts.json'), '{"a":1}');
  assert.ok(!fs.existsSync(path.join(dir, 'workouts.json.tmp')));
});

test('keepAside writes a new timestamped file each time', t => {
  const dir = tmpDir(t);
  const f = DataFile.keepAside(dir, 'garbage');
  assert.match(path.basename(f), /^workouts\.unreadable-\d+\.json$/);
  assert.equal(fs.readFileSync(f, 'utf8'), 'garbage');
});

test('safety copy: save, load, none yet', t => {
  const dir = tmpDir(t);
  assert.equal(DataFile.loadSnapshot(dir), null);
  DataFile.saveSnapshot(dir, '{"reason":"reset"}');
  assert.equal(DataFile.loadSnapshot(dir), '{"reason":"reset"}');
  assert.throws(() => DataFile.saveSnapshot(dir, 'nope'));
});

test('a malformed collection cannot replace a last-good desktop backup on read', t => {
  const dir = tmpDir(t);
  fs.writeFileSync(path.join(dir, 'workouts.bak.json'), '{"sessions":[]}');
  DataFile.saveData(dir, '{"sessions":false}');
  DataFile.loadData(dir);
  assert.equal(read(dir, 'workouts.bak.json'), '{"sessions":[]}');
  assert.equal(DataFile.loadBackups(dir)[0].text, '{"sessions":[]}');
});

test('desktop size checks count UTF-8 bytes before parsing', () => {
  assert.throws(() => DataFile.checkText('界'.repeat(18 * 1024 * 1024)), /Invalid data/);
});
