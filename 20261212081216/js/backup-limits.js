// The importer holds the JSON text, parsed data and image blobs at once.
export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;
const MAX_PHOTO_BYTES = 80 * 1024 * 1024;

export function checkPhotoBudget(photoData, limit = MAX_PHOTO_BYTES) {
  let total = 0;
  for (const value of Object.values(photoData || {})) {
    if (typeof value !== 'string') throw new Error('Invalid photo data');
    const start = value.indexOf(',') + 1;
    const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
    // Count embedded whitespace conservatively rather than decoding first.
    total += Math.max(0, Math.floor((value.length - start) * 3 / 4) - padding);
    if (total > limit) throw new Error('Backup photos exceed the 80 MiB limit');
  }
}
