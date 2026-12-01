// Smoke test: `SMOKE_PHASE=write npm run smoke`, then `SMOKE_PHASE=read npm run smoke`.
// Point WORKOUT_DATA_DIR at a throwaway folder so your real data is untouched.
const { app } = require('electron');

process.env.WORKOUT_SMOKE = '1';
const phase = process.env.SMOKE_PHASE || 'write';

const WRITE = `(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  Sample.load();
  App.go('workouts');
  await wait(200);
  document.querySelector('[data-act=start-workout]').click();
  await wait(300);
  document.querySelector('[data-act=set-done][data-i="0"][data-j="0"]').click();
  const w = document.querySelector('[data-in=sess-set][data-f=weight][data-i="0"][data-j="1"]');
  w.value = '101.5'; w.dispatchEvent(new Event('input', { bubbles: true }));
  return { bridge: !!window.desktop, dataPath: window.desktop && window.desktop.dataPath,
           sessions: Store.data.sessions.length, active: !!Store.data.active, timer: !document.getElementById('timerbar').hidden,
           exercises: H.allExercises().length };
})()`;

const READ = `(async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(300);
  const a = Store.data.active;
  App.go('stats');
  await wait(300);
  return { sessions: Store.data.sessions.length, workouts: Store.data.workouts.length, measurements: Store.data.measurements.length,
           activeName: a && a.name, firstSetDone: a && a.items[0].sets[0].done, typedWeight: a && a.items[0].sets[1].weight,
           statsTiles: document.querySelectorAll('.tile').length, bodyMap: !!document.querySelector('.bodymap svg') };
})()`;

app.on('browser-window-created', (_e, win) => {
  win.webContents.on('preload-error', (_ev, p, err) => console.log('PRELOAD ERROR', p, String(err)));
  win.webContents.on('console-message', (ev) => { if (ev.level === 'error' || ev.level === 'warning') console.log('CONSOLE', ev.level, ev.message); });
  win.webContents.once('did-finish-load', async () => {
    let out;
    try {
      await new Promise(r => setTimeout(r, 800));
      out = await win.webContents.executeJavaScript(phase === 'write' ? WRITE : READ);
    } catch (e) { out = { error: String(e) }; }
    console.log('SMOKE', phase, JSON.stringify(out));
    win.close(); // closing right after typing exercises the save-on-close path
    setTimeout(() => app.exit(0), 800);
  });
});

require('./main.js');
