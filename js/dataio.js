import { MAX_BACKUP_BYTES, checkPhotoBudget } from './backup-limits.js';
import { parseCSV, exportCSV, normalize, buildSessions, exactMatch, bestMatches } from './csv.js';
import { App } from './app.js';
import { H } from './calc.js';
import { Store } from './store.js';
import { Photos } from './photos.js';
import { UI } from './ui.js';

/* CSV export and import (Strong, Hevy, or this app's own CSV). */
const { esc } = H;

/** Full import flow: read file, map unknown exercise names, add sessions. */
async function importFile(file) {
  const text = await file.text();
  const { format, sets } = normalize(parseCSV(text));
  if (format === 'unknown' || !sets.length) { UI.toast('Unrecognized CSV — export from Strong or Hevy, or this app'); return; }
  const additions = [];
  const names = [...new Set(sets.map(x => x.exercise).filter(Boolean))];
  const mapping = Object.create(null);
  const unknown = [];
  names.forEach(n => { const e = exactMatch(n); if (e) mapping[n] = e.id; else unknown.push(n); });
  if (unknown.length && !(await mapUnknown(unknown, mapping, additions))) return;
  const sessions = buildSessions(sets, mapping);
  if (!sessions.length) { UI.toast('Nothing new to import — these workouts are already here'); return; }
  if (!(await UI.confirm(`Import ${sessions.length} workout${sessions.length === 1 ? '' : 's'} from ${format} (${H.fmtDate(Math.min(...sessions.map(s => s.start)))} – ${H.fmtDate(Math.max(...sessions.map(s => s.start)))})?`, { ok: 'Import', title: `Import from ${format}` }))) return;
  if (!(await safetyCopy('csv-import'))) return;
  Store.data.customExercises.push(...additions);
  H.rebuildExIndex();
  Store.data.sessions.push(...sessions);
  Store.save();
  UI.toast(`Imported ${sessions.length} workouts`, { action: 'Undo', onAction: restoreSafetyCopy });
  App.go('history');
}

/* ---------- safety copy before destructive actions ---------- */
const REASONS = { unit: 'switching the weight unit', import: 'importing a backup', reset: 'deleting all data', 'csv-import': 'a CSV import', restore: 'restoring a safety copy' };
const reasonText = r => REASONS[r] || r;

/** Keep a copy of the data (default: current) before a destructive action. Resolves false if the user backs out. */
async function safetyCopy(reason, data) {
  try {
    await Store.snapshot(reason, data);
  } catch (e) {
    console.error('Safety copy failed', e);
    return UI.confirm(`Couldn't save a safety copy of your data first (${e.message}). Continue anyway? Export a backup first if you're unsure.`, { ok: 'Continue anyway', danger: true, title: 'No safety copy' });
  }
  // the old safety copy is gone: so are the photos only it listed
  await Photos.prune().catch(e => console.error('Could not tidy up photos', e));
  return true;
}

/** The backup file's text: the data plus the photos' images (photoData). */
async function backupText() {
  const photoData = await Photos.exportData();
  const text = JSON.stringify({ ...Store.data, photoData });
  // Keep export available even when a large archive needs offline processing.
  try {
    checkPhotoBudget(photoData);
    if (new Blob([text]).size > MAX_BACKUP_BYTES) throw new Error('Backup exceeds 128 MiB');
  } catch (e) {
    UI.toast(e.message + '. This archive is too large to import directly.');
  }
  return text;
}

/** Remove the entry `id` from Store.data[key] (sessions, workouts, programs…) and show `msg` with Undo, which puts
 *  it back in its place. A small, targeted undo: unlike a safety copy it leaves the rest of the data and the
 *  safety copy alone. `onUndo(item, list)` can fix things up before it is saved. Returns the removed entry. */
function removeWithUndo(key, id, msg, onUndo) {
  const data = Store.data, list = data[key], i = list.findIndex(x => x.id === id);
  if (i < 0) return null;
  const [item] = list.splice(i, 1);
  Store.save();
  UI.toast(msg, {
    action: 'Undo',
    onAction: () => {
      const now = Store.data[key];
      if (Store.data !== data || now.some(x => x.id === id)) return; // the data was replaced meanwhile
      now.splice(Math.min(i, now.length), 0, item);
      if (onUndo) onUndo(item, now);
      Store.save();
      App.refresh();
    },
  });
  return item;
}

/** Swap the current data with the safety copy (used by Undo toasts and Settings → Restore). */
async function restoreSafetyCopy() {
  try {
    const snap = await Store.restoreSnapshot();
    UI.Timer.stop();
    App.applyTheme();
    UI.toast(`Restored your data from before ${reasonText(snap.reason)}`);
    App.go('');
  } catch (e) {
    UI.toast('Could not restore: ' + e.message);
  }
}

/** Ask how to map exercise names that don't match the library. Resolves true when done. */
function mapUnknown(unknown, mapping, additions) {
  return new Promise(res => {
    let done = false;
    const m = UI.modal({
      title: `Match ${unknown.length} exercise${unknown.length === 1 ? '' : 's'}`, wide: true,
      body: `<p class="muted small">These names aren't in the library. Pick the closest exercise, or keep it as a new custom exercise.</p>
        <div class="map-list">${unknown.map((n, i) => {
          const opts = bestMatches(n);
          return `<label class="field"><span>${esc(n)}</span><select data-map="${i}">
            <option value="__new">➕ Create “${esc(n)}” as custom</option>
            ${opts.map(([e, sc], k) => `<option value="${e.id}" ${k === 0 && sc >= 0.5 ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}
          </select></label>`;
        }).join('')}</div>`,
      footer: `<button class="btn ghost" data-modal-close>Cancel</button><button class="btn primary" data-map-ok>Continue</button>`,
      onClose: () => { if (!done) res(false); },
    });
    m.el.querySelector('[data-map-ok]').onclick = () => {
      m.el.querySelectorAll('[data-map]').forEach(sel => {
        const n = unknown[+sel.dataset.map];
        if (sel.value === '__new') {
          const guess = bestMatches(n, 1)[0][0];
          const id = 'custom-' + H.uid();
          additions.push({ id, name: n, primary: guess.primary.slice(), secondary: guess.secondary.slice(), equipment: guess.equipment, custom: true, description: 'Imported' });
          mapping[n] = id;
        } else mapping[n] = sel.value;
      });
      done = true; m.close(); res(true);
    };
  });
}

export const DataIO = { parseCSV, exportCSV, importFile, normalize, buildSessions, safetyCopy, restoreSafetyCopy, reasonText, backupText, removeWithUndo };
