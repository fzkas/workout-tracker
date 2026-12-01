// Exposes a small, fixed save/load API to the page. The page gets no Node access.
const { contextBridge, ipcRenderer } = require('electron');

const info = ipcRenderer.sendSync('app:info');

contextBridge.exposeInMainWorld('desktop', {
  dataPath: info.dataFile,
  load: () => ipcRenderer.invoke('data:load'),
  save: (text) => ipcRenderer.invoke('data:save', text),
  saveSync: (text) => ipcRenderer.sendSync('data:save-sync', text),
  openDataFolder: () => ipcRenderer.invoke('app:open-data-folder'),
  exportBackup: () => ipcRenderer.invoke('app:export'),
});
