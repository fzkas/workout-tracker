import { H } from './calc.js';
import { Store } from './store.js';

/* Progress photos: images live in IndexedDB on this device; Store.data.photos keeps the list (id, date, note).
 * Backups carry the images as data URLs in `photoData` {id: "data:image/jpeg;base64,…"} (only in the backup
 * file, never in the saved data). An image is deleted once neither the data nor the safety copy lists it. */
const DB = 'workout-tracker-photos', STORE = 'photos';
let dbp = null;
const db = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
  });
};
/** Where the image blobs are kept (tests swap in a Map-backed one). */
const idb = {
  get: id => tx('readonly', s => s.get(id)),
  put: (id, blob) => tx('readwrite', s => s.put(blob, id)),
  del: id => tx('readwrite', s => s.delete(id)),
  keys: () => tx('readonly', s => s.getAllKeys()),
};
const urls = new Map();
const forget = id => { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); } };

/** Shrink to max 1280 px and JPEG-encode, so photos stay small. */
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  const img = bmp || await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.82));
}

async function add(file, date, note = '') {
  const blob = await shrink(file);
  const id = H.uid();
  await Photos.backend.put(id, blob);
  (Store.data.photos || (Store.data.photos = [])).push({ id, date: date || H.dayKey(new Date()), note });
  Store.save();
  return id;
}
async function url(id) {
  if (urls.has(id)) return urls.get(id);
  const blob = await Photos.backend.get(id);
  if (!blob) return null;
  const u = URL.createObjectURL(blob);
  urls.set(id, u);
  return u;
}
async function remove(id) {
  await Photos.backend.del(id);
  Store.data.photos = (Store.data.photos || []).filter(p => p.id !== id);
  forget(id);
  Store.save();
}
/** Fill every <img data-photo="id"> inside `root`. */
async function hydrate(root) {
  for (const img of root.querySelectorAll('img[data-photo]')) {
    const u = await url(img.dataset.photo).catch(() => null);
    if (u) img.src = u; else img.closest('.photo-tile')?.classList.add('missing');
  }
}
const list = () => (Store.data.photos || []).slice().sort((a, b) => b.date.localeCompare(a.date));

/* ---------- backups ---------- */
async function toDataURL(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(bin)}`;
}
function fromDataURL(s) {
  const m = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=\s]*)$/.exec(s);
  if (!m) throw new Error('A photo in the backup is damaged');
  const bin = atob(m[2].replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}
/** The images of the photos in `photos` (default: the current data), for a backup: {id: dataURL}. Missing ones are skipped. */
async function exportData(photos = Store.data.photos || []) {
  const out = {};
  for (const p of photos) {
    const blob = await Photos.backend.get(p.id);
    if (blob) out[p.id] = await toDataURL(blob);
  }
  return out;
}
/** Store the images from a backup's photoData, only those its photo list names. Throws (before writing
 *  anything) if one is damaged. Returns how many were written. */
async function importData(photoData, photos) {
  if (!photoData || typeof photoData !== 'object') return 0;
  const wanted = new Set((photos || []).map(p => p && p.id));
  const blobs = Object.entries(photoData).filter(([id, v]) => wanted.has(id) && typeof v === 'string').map(([id, v]) => [id, fromDataURL(v)]);
  if (!blobs.length) return 0;
  // A safety copy references image IDs, so never overwrite an existing blob.
  const existing = new Set(await Photos.backend.keys());
  const staged = new Map();
  try {
    for (const [id, blob] of blobs) {
      let dest = id;
      if (existing.has(id)) {
        do { dest = H.uid(); } while (existing.has(dest) || wanted.has(dest));
      }
      await Photos.backend.put(dest, blob);
      staged.set(id, dest);
      existing.add(dest);
    }
  } catch (error) {
    await Promise.allSettled([...staged.values()].map(id => Photos.backend.del(id)));
    throw error;
  }
  for (const photo of photos) {
    if (staged.has(photo.id)) photo.id = staged.get(photo.id);
  }
  return blobs.length;
}
/** Delete the images that neither the data nor the safety copy lists. Does nothing while the data couldn't
 *  be read or the safety copy can't be checked, so a photo is never lost by mistake. Returns how many went. */
async function prune() {
  if (Store.loadError) return 0;
  let snap;
  try { snap = await Store.loadSnapshot(); } catch (e) { return 0; }
  const keep = new Set([...(Store.data.photos || []), ...((snap && snap.data && snap.data.photos) || [])].map(p => p && p.id));
  let n = 0;
  for (const id of await Photos.backend.keys()) if (!keep.has(id)) { await Photos.backend.del(id); forget(id); n++; }
  return n;
}

const Photos = { add, url, remove, hydrate, list, exportData, importData, prune, backend: idb };
export { Photos };
