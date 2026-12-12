// Exposes a small, fixed save/load API to the page. The page gets no Node access.
const { contextBridge, ipcRenderer } = require('electron');

const info = ipcRenderer.sendSync('app:info');

contextBridge.exposeInMainWorld('desktop', {
  dataPath: info.dataFile,
  load: () => ipcRenderer.invoke('data:load'),
  saveBackup: text => ipcRenderer.invoke('data:backup-save', text),
  loadBackups: () => ipcRenderer.invoke('data:backups-load'),
  save: (text) => ipcRenderer.invoke('data:save', text),
  saveSync: (text) => ipcRenderer.sendSync('data:save-sync', text),
  keepAside: (text) => ipcRenderer.invoke('data:keep-aside', text),
  saveSnapshot: (text) => ipcRenderer.invoke('data:snapshot-save', text),
  loadSnapshot: () => ipcRenderer.invoke('data:snapshot-load'),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  exportBackup: () => ipcRenderer.invoke('app:export'),
});
