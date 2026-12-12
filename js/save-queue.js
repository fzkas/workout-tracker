export function createSaveQueue(adapter, notify) {
  let pending = null, saveTimer = null, writing = null;
  // Keep the latest edit until storage acknowledges it. All flush callers wait for
  // the same drain, including edits that arrive while a write is in flight.
  async function drain() {
    while (pending != null) {
      const text = pending;
      try {
        if (await adapter.save(text) === false) throw new Error('Write refused');
      } catch (e) {
        console.error('Failed to save', e);
        notify('Could not save your data to disk');
        return false;
      }
      if (pending === text) pending = null;
    }
    return true;
  }
  function flush() {
    clearTimeout(saveTimer);
    if (!writing) writing = drain().finally(() => { writing = null; });
    return writing;
  }
  function enqueue(text) {
    pending = text;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 300);
  }
  function close(event) {
    clearTimeout(saveTimer);
    if (pending == null) return;
    try {
      if (adapter.saveSync(pending)) { pending = null; return; }
    } catch (e) { console.error('Failed to save on close', e); }
    event.preventDefault();
    event.returnValue = false;
    notify('Could not save your data to disk');
  }
  return { enqueue, flush, close };
}
