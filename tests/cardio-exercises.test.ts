import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initialState,
  chooseWorkout,
  finishWorkout,
  parseState,
  cardioActivities,
  blankCardio,
  renameExercise,
  deleteExercise,
  exerciseInUse,
  exerciseSummaries,
  exerciseHistory,
  deleteSession,
  updateSavedSession,
  restartPlan,
  mergeExercises,
  historyCSV,
  overallPlan,
  refreshIdleDraft,
  errorText,
  type AppState,
} from '../lib/workouts.ts';
import { NotebookSync, type LocalRecord } from '../lib/notebook-sync.ts';
import { equal } from '../lib/sync-merge.ts';
const pushA = (s = initialState()) => chooseWorkout(s, s.queue.find(q => q.templateId === 'push-a')!.id);
function log(s: AppState, weight = 50, at?: string) {
  s = structuredClone(s);
  s.draft!.entries[0].sets[0] = { ...s.draft!.entries[0].sets[0], weight, reps: 8, completed: true };
  return finishWorkout(s, at);
}
const run = (s: AppState, activity: string, at?: string) => {
  s = chooseWorkout(s, s.queue.find(q => q.templateId === 'cardio')!.id);
  s.draft!.cardio = { ...s.draft!.cardio, activity, duration: 20 };
  return finishWorkout(parseState(s), at);
};

test('older notebooks read Zone 2 Elliptical as Elliptical without losing values', () => {
  const s = structuredClone(run(initialState(), 'Run'));
  s.history[0].cardio = { activity: 'Zone 2 Elliptical', duration: 41, distance: 3.2, heartRate: 133, unit: 'km' };
  s.templates.find(t => t.id === 'cardio')!.focus = 'Run or Zone 2 elliptical';
  const next = parseState(s);
  assert.deepEqual(next.history[0].cardio, {
    activity: 'Elliptical',
    duration: 41,
    distance: 3.2,
    heartRate: 133,
    unit: 'km',
  });
  assert.ok(!JSON.stringify(next).includes('Zone 2'));
  assert.ok(equal(parseState(structuredClone(next)), next));
});
test('any cardio type can be logged, is offered again, and is the next default', () => {
  let s = initialState();
  assert.deepEqual(cardioActivities(s), ['Run', 'Elliptical']);
  assert.equal(blankCardio(s).activity, 'Run');
  s = run(s, '  Stair   climber ');
  assert.equal(s.history[0].cardio.activity, 'Stair climber');
  assert.deepEqual(cardioActivities(s), ['Run', 'Elliptical', 'Stair climber']);
  assert.equal(blankCardio(s).activity, 'Stair climber');
  s = run(s, 'stair climber');
  assert.equal(cardioActivities(s).length, 3);
  assert.ok(historyCSV(s).includes('Stair climber'));
  const bad = structuredClone(s);
  bad.history[0].cardio.activity = '  ';
  assert.throws(() => parseState(bad));
});
test('restarting the queue starts Day 1 of a new cycle and keeps history', () => {
  let s = log(pushA());
  const history = s.history;
  s = restartPlan(s, overallPlan(s)[0].id);
  assert.deepEqual(
    s.queue.map(q => q.templateId),
    s.defaultOrder,
  );
  assert.equal(s.cycle, 2);
  assert.equal(s.draft!.queueId, s.queue[0].id);
  assert.deepEqual(s.history, history);
  parseState(structuredClone(s));
});
test('renaming fixes the name in the library, current workout, and history; duplicates are refused', () => {
  let s = log(pushA());
  s = pushA(restartPlan(s, overallPlan(s)[0].id));
  const id = s.draft!.entries[0].exerciseId;
  const next = renameExercise(s, id, '  Incline  Press ');
  assert.equal(next.library.find(e => e.id === id)!.name, 'Incline Press');
  assert.equal(next.draft!.entries[0].name, 'Incline Press');
  assert.equal(next.history[0].entries[0].name, 'Incline Press');
  assert.throws(() => renameExercise(s, id, 'chest fly'), /Merge them/);
  assert.throws(() => renameExercise(s, id, '  '), /1–100/);
  assert.equal(
    renameExercise(s, id, s.library.find(e => e.id === id)!.name.toUpperCase()).library.find(e => e.id === id)!.name,
    'INCLINE DB PRESS',
  );
});
test('only exercises nothing refers to can be deleted, along with their merged entries', () => {
  let s = initialState();
  assert.match(exerciseInUse(s, 'ex-1')!, /Push A/);
  assert.throws(() => deleteExercise(s, 'ex-1'), /Push A/);
  s = {
    ...s,
    library: [
      ...s.library,
      { id: 'typo', name: 'Benhc', step: 5, perHand: false },
      { id: 'typo2', name: 'Bench2', step: 5, perHand: false },
    ],
  };
  s = mergeExercises(s, 'typo2', 'typo');
  assert.equal(exerciseInUse(s, 'typo'), null);
  const next = parseState(deleteExercise(s, 'typo'));
  assert.ok(!next.library.some(e => e.id.startsWith('typo')));
  const logged = log(pushA());
  assert.match(exerciseInUse(logged, 'ex-1')!, /history/);
});
test('library summaries agree with full exercise history, including merged names', () => {
  let s = log(pushA(), 50, '2026-10-01T12:00:00.000Z');
  s = log(pushA(restartPlan(s, overallPlan(s)[0].id)), 55, '2026-10-09T12:00:00.000Z');
  s = mergeExercises(s, 'ex-1', 'ex-14');
  const all = exerciseSummaries(s);
  for (const e of s.library.filter(e => !e.mergedInto)) {
    const rows = exerciseHistory(s, e.id);
    assert.equal(all.get(e.id)?.sessions ?? 0, rows.length);
    if (rows.length) assert.equal(all.get(e.id)!.last, rows[0].session.completedAt);
  }
  assert.equal(all.get('ex-14')!.sessions, 2);
});
test('deleting a workout removes its linked cardio and refreshes only an untouched next workout', () => {
  let s = pushA();
  s.draft!.extraCardio = { ...blankCardio(s), duration: 12 };
  s = log(s, 75);
  assert.equal(s.history.length, 2);
  const parent = s.history.find(h => h.kind === 'strength')!;
  s = pushA(restartPlan(s, overallPlan(s)[0].id));
  assert.equal(s.draft!.entries[0].sets[0].weight, 75);
  const queue = s.queue;
  const next = parseState(deleteSession(s, parent.id));
  assert.equal(next.history.length, 0);
  assert.deepEqual(next.queue, queue);
  assert.equal(next.draft!.entries[0].sets[0].weight, null);
  const started = { ...s, draft: { ...s.draft!, startedAt: new Date().toISOString() } };
  assert.equal(deleteSession(started, parent.id).draft, started.draft);
  assert.equal(refreshIdleDraft(s), s);
  assert.throws(() => deleteSession(next, parent.id), /already/);
});
test('a saved workout can move to its real date with its cardio, but not into the future', () => {
  let s = pushA();
  s.draft!.extraCardio = { ...blankCardio(s), duration: 12 };
  s = log(s, 50, '2026-10-10T18:00:00.000Z');
  s = run(s, 'Run', '2026-10-09T12:00:00.000Z');
  const old = s.history.find(h => h.kind === 'strength')!,
    extra = s.history.find(h => h.afterWorkoutId === old.id)!;
  const next = updateSavedSession(s, old, { ...old, completedAt: '2026-10-08T18:00:00.000Z' }, extra.cardio, extra);
  assert.deepEqual(
    next.history.map(h => h.completedAt),
    ['2026-10-09T12:00:00.000Z', '2026-10-08T18:00:00.000Z', '2026-10-08T18:00:00.000Z'],
  );
  assert.equal(next.history.length, 3);
  assert.throws(
    () => updateSavedSession(s, old, { ...old, completedAt: new Date(Date.now() + 864e5).toISOString() }),
    /earlier/,
  );
  const added = updateSavedSession(
    s,
    old,
    { ...old, completedAt: '2026-10-08T18:00:00.000Z' },
    { ...extra.cardio, duration: 15 },
    extra,
  );
  assert.equal(added.history.find(h => h.afterWorkoutId === old.id)!.completedAt, '2026-10-08T18:00:00.000Z');
});
test('adding cardio while changing the date gives both the new date', () => {
  const s = log(pushA(), 50, '2026-10-10T18:00:00.000Z'),
    old = s.history[0];
  const next = updateSavedSession(
    s,
    old,
    { ...old, completedAt: '2026-10-08T18:00:00.000Z' },
    { ...blankCardio(s), duration: 9 },
  );
  assert.deepEqual(
    next.history.map(h => h.completedAt),
    ['2026-10-08T18:00:00.000Z', '2026-10-08T18:00:00.000Z'],
  );
});
test('validation problems read as a sentence, not raw JSON', () => {
  try {
    parseState({});
    assert.fail();
  } catch (e) {
    assert.ok(!errorText(e).includes('{'));
  }
});

test('an unchanged notebook is not downloaded or rewritten, and timers never reach the cloud alone', async () => {
  const state = initialState();
  let record: LocalRecord = { state, base: structuredClone(state), revision: 3, dirty: false, lastSyncAt: null },
    reads = 0,
    writes = 0,
    revision = 3,
    remote = structuredClone(state);
  const cloud = {
    revision: async () => revision,
    read: async () => {
      reads++;
      return { state: structuredClone(remote), revision };
    },
    write: async (s: AppState, r: number) => {
      assert.equal(r, revision);
      writes++;
      remote = structuredClone(s);
      return { state: structuredClone(s), revision: ++revision };
    },
  };
  const sync = new NotebookSync(
    {
      read: async () => structuredClone(record),
      write: async r => {
        record = structuredClone(r);
      },
      lock: async f => f(),
    },
    cloud,
  );
  await sync.sync();
  assert.deepEqual([reads, writes, sync.status.phase], [0, 0, 'synced']);
  const timed = { ...record.state, timer: { endsAt: Date.now() + 9e4, duration: 90, pausedRemaining: null } };
  await sync.save(timed, record.state);
  await sync.sync();
  assert.equal(writes, 0);
  assert.equal(record.dirty, false);
  assert.ok(record.state.timer.endsAt);
  const edited = { ...record.state, settings: { ...record.state.settings, sound: true } };
  await sync.save(edited, record.state);
  await sync.sync();
  assert.deepEqual([reads, writes, revision], [0, 1, 4]);
  assert.equal(remote.settings.sound, true);
  revision = 9;
  remote = { ...remote, settings: { ...remote.settings, vibration: true } };
  await sync.sync();
  assert.equal(reads, 1);
  assert.equal(record.state.settings.vibration, true);
  assert.equal(record.revision, 9);
  sync.stop();
});
