// CSV import/export in js/dataio.js (Strong, Hevy and this app's own format).
const test = require('node:test');
const assert = require('node:assert/strict');
const { storeEnv, plain, HOUR } = require('./helpers');

async function setup() {
  const env = await storeEnv();
  await env.load('js/dataio.js');
  return env.ctx;
}

test('parseCSV handles quotes, escaped quotes, CRLF, a BOM and ; as delimiter', async () => {
  const { DataIO } = await setup();
  const rows = plain(DataIO.parseCSV('﻿a,b,c\r\n1,"x, y","say ""hi"""\r\n2,,\n'));
  assert.deepEqual(rows, [{ a: '1', b: 'x, y', c: 'say "hi"' }, { a: '2', b: '', c: '' }]);
  assert.deepEqual(plain(DataIO.parseCSV('a;b\n1,5;2\n')), [{ a: '1,5', b: '2' }]);
  assert.deepEqual(plain(DataIO.parseCSV('a,b\n1,"multi\nline"')), [{ a: '1', b: 'multi\nline' }]);
});

test('normalize reads a Strong export', async () => {
  const { DataIO } = await setup();
  const csv = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes\n' +
    '2026-03-01 18:00:00,Push,1h 5m,Bench Press (Barbell),W,60,10,0,0,,\n' +
    '2026-03-01 18:00:00,Push,1h 5m,Bench Press (Barbell),1,100,5,0,0,felt good,\n';
  const { format, sets } = DataIO.normalize(DataIO.parseCSV(csv));
  assert.equal(format, 'Strong');
  assert.equal(sets.length, 2);
  assert.equal(sets[0].setType, 'W');
  assert.equal(sets[1].setType, 'N');
  assert.equal(sets[1].weight, '100');
  assert.equal(sets[1].reps, '5');
  assert.equal(sets[1].end - sets[1].start, 65 * 60 * 1000);
  assert.equal(sets[1].exNote, 'felt good');
});

test('normalize reads a Hevy export and converts kg to lb when the app uses lb', async () => {
  const ctx = await setup();
  ctx.Store.data.settings.unit = 'lb';
  const csv = 'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe\n' +
    'Legs,3 Mar 2026 18:30,3 Mar 2026 19:30,,Squat (Barbell),,,0,dropset,100,5,,,\n';
  const { format, sets } = ctx.DataIO.normalize(ctx.DataIO.parseCSV(csv));
  assert.equal(format, 'Hevy');
  assert.equal(sets[0].setType, 'D');
  assert.equal(sets[0].weight, '220.46');
  assert.equal(sets[0].end - sets[0].start, HOUR);
});

test('normalize rejects unknown CSVs', async () => {
  const { DataIO } = await setup();
  assert.equal(DataIO.normalize(DataIO.parseCSV('foo,bar\n1,2\n')).format, 'unknown');
  assert.equal(DataIO.normalize([]).format, 'empty');
});

test('export → import round trip in the app\'s own format', async () => {
  const ctx = await setup();
  const start = Date.UTC(2026, 2, 1, 17);
  ctx.Store.data.sessions = [{
    id: 'a', name: 'Push, heavy', start, end: start + HOUR, notes: 'note "1"',
    items: [{ uid: 'i', exId: 'bench-press-barbell', group: null, rest: 90, note: '', sets: [
      { uid: 'x', type: 'W', weight: '60', reps: '10', done: true },
      { uid: 'y', type: 'N', weight: '100', reps: '5', done: true },
    ] }],
  }];
  const { format, sets } = ctx.DataIO.normalize(ctx.DataIO.parseCSV(ctx.DataIO.exportCSV()));
  assert.equal(format, 'Rise');
  assert.deepEqual(plain(sets.map(s => [s.workout, s.exercise, s.setType, s.weight, s.reps, s.notes])), [
    ['Push, heavy', 'Bench Press (Barbell)', 'W', '60', '10', 'note "1"'],
    ['Push, heavy', 'Bench Press (Barbell)', 'N', '100', '5', 'note "1"'],
  ]);
  assert.equal(sets[0].start, start);
});

test('buildSessions groups sets into sessions and skips workouts that are already there', async () => {
  const ctx = await setup();
  const t = Date.UTC(2026, 2, 1, 17);
  const row = (start, exercise, extra = {}) => ({ workout: 'Push', start, end: NaN, notes: '', exercise, setType: 'N', weight: '100', reps: '5', dist: '', time: '', ...extra });
  const sets = [row(t, 'Bench'), row(t, 'Bench'), row(t, 'Fly'), row(t + 86400000, 'Bench'), row(t, 'Unmapped')];
  const map = { Bench: 'bench-press-barbell', Fly: 'chest-fly-cable' };
  const out = ctx.DataIO.buildSessions(sets, map);
  assert.equal(out.length, 2);
  assert.equal(out[0].items.length, 2);
  assert.equal(out[0].items[0].sets.length, 2);
  assert.equal(out[0].end - out[0].start, HOUR, 'missing end time → one hour');

  ctx.Store.data.sessions.push({ ...out[0], start: t + 30000 });
  assert.equal(ctx.DataIO.buildSessions(sets, map).length, 1, 'same name within a minute = already imported');
});

test('declining CSV confirmation leaves no new custom exercise', async () => {
  const { UI, DataIO, Store } = await setup();
  const ok = {};
  UI.modal = () => ({ el: { querySelector: () => ok, querySelectorAll: () => [{ dataset: { map: '0' }, value: '__new' }] }, close() {} });
  UI.confirm = async () => false;
  const result = DataIO.importFile({ text: async () => 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps\n2026-03-01 18:00:00,Push,45m,Unknown custom movement,1,20,10' });
  await new Promise(resolve => setImmediate(resolve));
  ok.onclick();
  await result;
  assert.equal(Store.data.customExercises.length, 0);
});

test('spreadsheet text is guarded, numeric values and original notes round trip', async () => {
  const { Store, DataIO } = await setup();
  const notes = ['=1+1', '+text', '-title', '@name', "'=literal", '  =text', '＝text', 'hello\rthere', 'a,"b"\nline'];
  Store.data.sessions = notes.map((note, i) => ({
    id: String(i), start: 1000 + i, name: note, notes: note,
    items: [{ exId: 'bench-press-barbell', note, sets: [{ weight: '-2.5', reps: '2' }] }],
  }));
  const csv = DataIO.exportCSV();
  const rows = DataIO.parseCSV(csv);
  assert.equal(rows.length, notes.length);
  for (const row of rows) {
    for (const key of ['title', 'description', 'exercise_notes']) assert.doesNotMatch(row[key], /^[=+@＝-]/);
    assert.equal(row.weight, '-2.5');
  }
  assert.deepEqual(plain(DataIO.normalize(rows).sets.map(s => s.notes)), notes);
});
