// The desktop app's data files. Kept out of main.js so plain Node can test it (test/datafile.test.js).
//   workouts.json                 the data
//   workouts.bak.json             copy of the last file that read fine, made at every launch
//   workouts.before-change.json   safety copy taken before an import / delete all (see Store.snapshot)
//   workouts.unreadable-<ms>.json data that couldn't be read, kept when the user starts fresh or restores a backup
const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 50 * 1024 * 1024;

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function checkText(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_BYTES) throw new Error('Invalid data');
  JSON.parse(text);
  return text;
}

/**
 * The saved data as text, or null when there is no file yet (first launch).
 * Unreadable JSON is returned as is: the page shows a recovery screen and saves nothing until the user decides.
 * Any other read error throws, so the page never mistakes it for a first launch and saves over the file.
 */
function loadData(dir) {
  let text;
  try {
    text = fs.readFileSync(path.join(dir, 'workouts.json'), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  return text;
}

// Store.init rotates this only after schema and nested data validation.
const saveBackup = (dir, text) => writeAtomic(path.join(dir, 'workouts.bak.json'), checkText(text));
function loadBackups(dir) {
  try {
    return [{ kind: 'bak', text: fs.readFileSync(path.join(dir, 'workouts.bak.json'), 'utf8') }];
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('Cannot read last-good copy', e);
    return [];
  }
}

const saveData = (dir, text) => writeAtomic(path.join(dir, 'workouts.json'), checkText(text));

/** Keeps unreadable data in its own file. Returns the file's path. */
function keepAside(dir, text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > MAX_BYTES) throw new Error('Invalid data');
  const file = path.join(dir, `workouts.unreadable-${Date.now()}.json`);
  writeAtomic(file, text);
  return file;
}

const saveSnapshot = (dir, text) => writeAtomic(path.join(dir, 'workouts.before-change.json'), checkText(text));

function loadSnapshot(dir) {
  try {
    return fs.readFileSync(path.join(dir, 'workouts.before-change.json'), 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

module.exports = { loadData, saveBackup, loadBackups, saveData, keepAside, saveSnapshot, loadSnapshot, checkText, writeAtomic };
