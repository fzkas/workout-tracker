// The preload needs synchronous IPC for startup and close. Reject unexpected
// senders before invoking any handler, including those synchronous channels.
function trustedIPC(ipcMain, getContents, page) {
  function allowed(event) {
    const contents = getContents();
    if (!contents || contents.isDestroyed() || event.sender !== contents) return false;
    const frame = event.senderFrame;
    return !!frame && frame === contents.mainFrame && frame.url.split('#', 1)[0] === page;
  }
  return {
    on(channel, handler) {
      ipcMain.on(channel, (event, ...args) => {
        if (!allowed(event)) { event.returnValue = false; return; }
        handler(event, ...args);
      });
    },
    handle(channel, handler) {
      ipcMain.handle(channel, async (event, ...args) => {
        if (!allowed(event)) throw new Error('Untrusted IPC sender');
        return handler(event, ...args);
      });
    },
  };
}

module.exports = { trustedIPC };
