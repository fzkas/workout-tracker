// Workout Tracker: desktop shell.
// Loads index.html in its own window and keeps your data in a JSON file on disk.
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

app.setName('Workout Tracker');

// A custom data dir (used by tests) also gets its own browser profile, so it never clashes with the running app.
if (process.env.WORKOUT_DATA_DIR) app.setPath('userData', path.join(process.env.WORKOUT_DATA_DIR, 'profile'));
const dataDir = process.env.WORKOUT_DATA_DIR || app.getPath('userData');
const dataFile = path.join(dataDir, 'workouts.json');
const backupFile = path.join(dataDir, 'workouts.bak.json');
const windowFile = path.join(dataDir, 'window.json');
const MAX_BYTES = 50 * 1024 * 1024;

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

// Returns the saved data as text, or null on first launch.
// A good file is copied to workouts.bak.json on every load; an unreadable one is moved aside, never overwritten.
function loadData() {
  let text;
  try {
    text = fs.readFileSync(dataFile, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('Could not read data:', e);
    return null;
  }
  try {
    JSON.parse(text);
  } catch {
    const aside = path.join(dataDir, `workouts.unreadable-${Date.now()}.json`);
    try { fs.renameSync(dataFile, aside); } catch {}
    return null;
  }
  try { fs.copyFileSync(dataFile, backupFile); } catch {}
  return text;
}

function checkText(text) {
  if (typeof text !== 'string' || text.length > MAX_BYTES) throw new Error('Invalid data');
  JSON.parse(text);
  return text;
}

ipcMain.on('app:info', (e) => { e.returnValue = { dataFile }; });
ipcMain.handle('data:load', () => loadData());
ipcMain.handle('data:save', (_e, text) => { writeAtomic(dataFile, checkText(text)); return true; });
// Used when the window closes, so the last few keystrokes are never lost.
ipcMain.on('data:save-sync', (e, text) => {
  try { writeAtomic(dataFile, checkText(text)); e.returnValue = true; }
  catch (err) { console.error(err); e.returnValue = false; }
});
ipcMain.handle('app:open-data-folder', () => shell.openPath(dataDir));
ipcMain.handle('app:export', (e) => exportData(BrowserWindow.fromWebContents(e.sender)));

async function exportData(win) {
  const stamp = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Export workout backup',
    defaultPath: path.join(app.getPath('documents'), `workout-tracker-backup-${stamp}.json`),
    filters: [{ name: 'Workout Tracker backup', extensions: ['json'] }],
  });
  if (canceled || !filePath) return;
  try {
    const text = await win.webContents.executeJavaScript('JSON.stringify(Store.data, null, 2)');
    fs.writeFileSync(filePath, text, 'utf8');
  } catch (e) {
    dialog.showErrorBox('Export failed', String(e.message || e));
  }
}

function defaultBounds() {
  const a = screen.getPrimaryDisplay().workArea;
  const width = Math.min(1320, a.width), height = Math.min(900, a.height);
  return { x: a.x + Math.round((a.width - width) / 2), y: a.y + Math.round((a.height - height) / 2), width, height };
}

// Reopen where the window was last left, if that spot is still on a screen.
function savedBounds() {
  try {
    const b = JSON.parse(fs.readFileSync(windowFile, 'utf8'));
    const onScreen = screen.getAllDisplays().some(({ workArea: a }) =>
      b.x < a.x + a.width - 100 && b.x + b.width > a.x + 100 && b.y >= a.y - 10 && b.y < a.y + a.height - 100);
    if (onScreen && b.width >= 380 && b.height >= 480) return b;
  } catch {}
  return null;
}

function buildMenu() {
  const run = (code) => (_i, w) => w && w.webContents.executeJavaScript(code, true);
  const go = (route) => run(`location.hash = ${JSON.stringify('#/' + route)}`);
  return Menu.buildFromTemplate([
    {
      label: 'Tracker',
      submenu: [
        { label: 'Export backup…', accelerator: 'CmdOrCtrl+S', click: (_i, w) => w && exportData(w) },
        { label: 'Import backup…', accelerator: 'CmdOrCtrl+O', click: run(`location.hash = '#/settings'; setTimeout(() => document.querySelector('[data-ch=import]').click(), 100)`) },
        { label: 'Open data folder', click: () => shell.openPath(dataDir) },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Workout',
      submenu: [
        { label: 'Start empty workout', accelerator: 'CmdOrCtrl+N', click: run(`App.actions['start-empty']()`) },
        { label: 'Resume workout', accelerator: 'CmdOrCtrl+R', click: go('session') },
        { label: 'Timer & stopwatch', accelerator: 'CmdOrCtrl+T', click: run(`UI.timerModal()`) },
        { label: 'New workout template', accelerator: 'CmdOrCtrl+Shift+N', click: go('workouts/new') },
      ],
    },
    {
      label: 'Go',
      submenu: [
        { label: 'Dashboard', accelerator: 'CmdOrCtrl+1', click: go('') },
        { label: 'Workouts', accelerator: 'CmdOrCtrl+2', click: go('workouts') },
        { label: 'History', accelerator: 'CmdOrCtrl+3', click: go('history') },
        { label: 'Statistics', accelerator: 'CmdOrCtrl+4', click: go('stats') },
        { label: 'Monthly report', accelerator: 'CmdOrCtrl+5', click: go('report') },
        { label: 'Measurements', accelerator: 'CmdOrCtrl+6', click: go('measurements') },
        { label: 'Exercises', accelerator: 'CmdOrCtrl+7', click: go('exercises') },
        { label: 'Settings', accelerator: 'CmdOrCtrl+,', click: go('settings') },
        { type: 'separator' },
        { label: 'Back', accelerator: 'Alt+Left', click: run('history.back()') },
        { label: 'Forward', accelerator: 'Alt+Right', click: run('history.forward()') },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { role: 'zoomIn', accelerator: 'CmdOrCtrl+=' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { type: 'separator' },
        { role: 'reload', accelerator: 'F5' },
        { role: 'toggleDevTools' },
      ],
    },
  ]);
}

function createWindow() {
  const saved = savedBounds();
  const win = new BrowserWindow({
    ...(saved || defaultBounds()),
    minWidth: 380,
    minHeight: 480,
    show: false,
    title: 'Workout Tracker',
    backgroundColor: '#0b0b0d',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false, // keep the rest timer accurate while the window is in the background
    },
  });
  if (saved && saved.maximized) win.maximize();
  win.on('close', () => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(windowFile, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }));
    } catch {}
  });
  // Links to websites open in the normal browser; the app window never leaves the tracker.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    e.preventDefault();
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });
  if (!process.env.WORKOUT_SMOKE) win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'index.html'));
  return win;
}

// One window at a time, so two copies never write the same save file.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(buildMenu());
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
