import { H } from './calc.js';

// Validate persisted structures without coercing partially typed workout values.
function requireValue(valid, path, expected) {
  if (!valid) throw new Error(`Invalid data at ${path}. Expected ${expected}.`);
}

const isText = value => typeof value === 'string';
const isId = value => isText(value) && value.length > 0;
const isTimestamp = value => Number.isFinite(value) && Number.isFinite(new Date(value).getTime());
const isInput = value => isText(value) || Number.isFinite(value);

function record(value, path) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value), path, 'an object');
}

function strings(values, path) {
  requireValue(Array.isArray(values) && values.every(isId), path, 'a list of non-empty strings');
}

function entries(values, path, visit) {
  requireValue(Array.isArray(values), path, 'a list');
  values.forEach((value, index) => {
    const key = `${path}[${index}]`;
    record(value, key);
    visit(value, key);
  });
}

function validateSet(set, path) {
  if (set.type !== undefined) requireValue(['N', 'W', 'D', 'F'].includes(set.type), path + '.type', 'a set type');
  if (set.done !== undefined) requireValue(typeof set.done === 'boolean', path + '.done', 'true or false');
  if (set.at != null) requireValue(isTimestamp(set.at), path + '.at', 'a timestamp');
  if (set.pr != null) strings(set.pr, path + '.pr');
  for (const field of ['weight', 'reps', 'time', 'dist', 'rir', 'tw', 'tr', 'tt', 'td', 'trir']) {
    if (set[field] != null) requireValue(isInput(set[field]), path + '.' + field, 'text or a number');
  }
}

function validateWorkout(workout, path) {
  requireValue(isId(workout.id), path + '.id', 'a workout ID');
  if (workout.name != null) requireValue(isText(workout.name), path + '.name', 'text');
  entries(workout.items, path + '.items', (item, key) => {
    requireValue(isId(item.exId), key + '.exId', 'an exercise ID');
    if (item.rest != null) requireValue(Number.isFinite(item.rest) && item.rest >= 0, key + '.rest', 'seconds');
    entries(item.sets, key + '.sets', validateSet);
  });
}

function validateSession(session, path) {
  validateWorkout(session, path);
  requireValue(isTimestamp(session.start), path + '.start', 'a start time');
  if (session.end != null) requireValue(isTimestamp(session.end), path + '.end', 'an end time');
}

function datedEntry(entry, path) {
  requireValue(isId(entry.id), path + '.id', 'an ID');
  const date = new Date(entry.date);
  requireValue(isText(entry.date) && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === entry.date,
    path + '.date', 'a calendar date in YYYY-MM-DD format');
}

/** Older backups may omit whole collections. Explicitly malformed ones must not override defaults. */
export function validateEntries(data) {
  const { workouts = [], sessions = [], customExercises = [], measurements = [],
    photos = [], programs = [], favorites = [] } = data;
  entries(workouts, 'workouts', validateWorkout);
  entries(sessions, 'sessions', validateSession);
  if (data.active != null) validateSession(data.active, 'active');
  strings(favorites, 'favorites');
  entries(customExercises, 'customExercises', (exercise, path) => {
    requireValue(isId(exercise.id), path + '.id', 'an exercise ID');
    requireValue(isText(exercise.name), path + '.name', 'an exercise name');
    strings(exercise.primary, path + '.primary');
    strings(exercise.secondary, path + '.secondary');
  });
  entries(photos, 'photos', datedEntry);
  entries(measurements, 'measurements', (entry, path) => {
    datedEntry(entry, path);
    for (const { key } of H.MEASURE_FIELDS) {
      if (entry[key] != null) requireValue(isInput(entry[key]), path + '.' + key, 'a measurement');
    }
  });
  entries(programs, 'programs', (program, path) => {
    requireValue(isId(program.id), path + '.id', 'a program ID');
    strings(program.routineIds, path + '.routineIds');
    for (const field of ['daysPerWeek', 'weeks']) {
      requireValue(Number.isInteger(program[field]) && program[field] > 0, path + '.' + field, 'a positive integer');
    }
  });
}
