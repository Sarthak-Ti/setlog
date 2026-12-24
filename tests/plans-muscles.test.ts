import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addExercise,
  allPlans,
  backupJSON,
  chooseWorkout,
  deletePlan,
  exerciseInUse,
  finishWorkout,
  freshDays,
  initialState,
  mergeExercises,
  overallPlan,
  parseBackup,
  parseState,
  queuePlanDay,
  restartPlan,
  savePlan,
  setPerHand,
  updateExercise,
  usePlan,
  type AppState,
} from '../lib/workouts.ts';
import { guessMuscles, muscles } from '../lib/muscles.ts';
import { loggedVolume, plannedVolume, musclesOf } from '../lib/volume.ts';
import { mergeNotebooks, SyncConflict } from '../lib/sync-merge.ts';
import { NotebookSync, type LocalRecord, type CloudRecord } from '../lib/notebook-sync.ts';

const day = (templateId: string, exerciseId: string, sets = 3) => ({
  id: `d-${templateId}`,
  templateId,
  exercises: [{ exerciseId, sets, optional: false }],
});
const upper = (s: AppState) =>
  savePlan(s, { id: 'p2', name: '  Upper  Lower ', days: [day('push-a', 'ex-14'), day('leg-a', 'ex-5')] });
test('plans are saved beside the one in use, then swapped in without losing either', () => {
  const start = initialState(),
    s = upper(start);
  assert.deepEqual(
    allPlans(s).map(p => p.name),
    ['My plan', 'Upper Lower'],
  );
  assert.deepEqual(s.queue, start.queue);
  const used = restartPlan(usePlan(s, 'p2'), 'd-push-a');
  parseState(used);
  assert.deepEqual(
    allPlans(used).map(p => p.name),
    ['Upper Lower', 'My plan'],
  );
  assert.equal(used.queue.length, 2);
  assert.equal(used.draft!.entries[0].exerciseId, 'ex-14');
  assert.equal(queuePlanDay(used, used.queue[1])!.id, 'd-leg-a');
  const back = restartPlan(usePlan(used, 'plan'), allPlans(used)[1].days[0].id);
  parseState(back);
  assert.equal(back.queue.length, 10);
  assert.equal(allPlans(back)[1].days.length, 2);
});
test('finishing the last day repeats the plan in use', () => {
  let s = restartPlan(usePlan(upper(initialState()), 'p2'), 'd-leg-a');
  s.draft!.entries[0].sets[0] = { ...s.draft!.entries[0].sets[0], weight: 100, completed: true };
  s = finishWorkout(s);
  assert.deepEqual(
    s.queue.map(q => q.templateId),
    ['push-a', 'leg-a'],
  );
});
test('plans are checked: names, days, and deleting the one in use', () => {
  const s = upper(initialState());
  assert.throws(
    () => savePlan(s, { id: 'p3', name: 'my PLAN', days: [day('push-a', 'ex-1')] }),
    /already has this name/,
  );
  assert.throws(() => savePlan(s, { id: 'p3', name: 'Empty', days: [] }), /at least one day/);
  assert.throws(() => savePlan(s, { id: 'p3', name: ' ', days: [day('push-a', 'ex-1')] }), /name/);
  assert.throws(() => deletePlan(s, 'plan'), /Switch to another/);
  assert.equal(allPlans(deletePlan(s, 'p2')).length, 1);
  const renamed = savePlan(s, { ...allPlans(s)[0], name: 'PPL' });
  assert.equal(allPlans(renamed)[0].name, 'PPL');
  assert.deepEqual(renamed.queue, s.queue);
  const copy = freshDays(allPlans(s)[0].days);
  assert.equal(new Set([...copy, ...allPlans(s)[0].days].map(d => d.id)).size, 20);
});
test('exercises used only by a waiting plan are protected, and merges reach it', () => {
  let { state, id } = addExercise(initialState(), 'Barbell Bench');
  assert.equal(addExercise(state, 'barbell bench').id, id);
  state = savePlan(state, { id: 'p2', name: 'Bench', days: [day('push-a', id)] });
  assert.match(exerciseInUse(state, id)!, /Bench plan/);
  state = { ...state, library: state.library.map(e => (e.id === id ? { ...e, perHand: true } : e)) };
  state = updateExercise(updateExercise(state, 'ex-14', { note: ' seat 4 ' }), id, { note: 'slow' });
  const merged = mergeExercises(state, id, 'ex-14');
  parseState(merged);
  assert.equal(allPlans(merged)[1].days[0].exercises[0].exerciseId, 'ex-14');
  assert.equal(merged.library.find(e => e.id === 'ex-14')!.note, 'seat 4\nslow');
});
test('notes, muscles and plans survive a backup; older backups still open', () => {
  let s = updateExercise(upper(initialState()), 'ex-1', {
    note: 'bench on 3',
    muscles: { direct: ['chest'], indirect: [] },
  });
  const again = parseBackup(backupJSON(s));
  assert.equal(again.library[0].note, 'bench on 3');
  assert.equal(allPlans(again).length, 2);
  s = updateExercise(s, 'ex-1', { note: '  ' });
  assert.equal(s.library[0].note, undefined);
  const { otherPlans, planId, planName, features, ...old } = s;
  assert.equal(allPlans(parseState(old))[0].name, 'My plan');
});
test('muscles are guessed for every exercise in the notebook', () => {
  const want: Record<string, string> = {
    'Incline DB Press': 'chest',
    'Chest Fly': 'chest',
    'Side Lateral Fly': 'side-delts',
    'Overhead DB Triceps': 'triceps',
    'Zercher Squat': 'quads',
    'Leg Curl': 'hamstrings',
    'Leg Extension': 'quads',
    Calves: 'calves',
    'Cable Row': 'back',
    'Cable Lat Pulldown': 'back',
    'Incline DB Curl': 'biceps',
    Forearms: 'forearms',
    'Overhead Shoulder Press': 'front-delts',
    'Flat DB Press': 'chest',
    'Cable Triceps Pushdown': 'triceps',
    RDL: 'hamstrings',
    'Leg Press (wide / glute)': 'quads',
    'Face Pull': 'rear-delts',
    'Rear Delt Fly': 'rear-delts',
    'Zottman Curl': 'biceps',
    'flat machine press': 'chest',
    'dumbell fly': 'chest',
    'dumbell chest fly': 'chest',
    'dumbell chest press': 'chest',
    'sissy squat': 'quads',
    'Close-grip bench press': 'triceps',
    'Hammer curl': 'biceps',
    'Cable crunch': 'core',
    'Pull-ups': 'back',
    'Barbell row': 'back',
    'Bulgarian split squat': 'quads',
    'Hip thrust': 'glutes',
  };
  for (const [name, muscle] of Object.entries(want)) assert.equal(guessMuscles(name)?.direct[0], muscle, name);
  assert.deepEqual(guessMuscles('Flat DB Press'), { direct: ['chest'], indirect: ['triceps', 'front-delts'] });
  assert.deepEqual(guessMuscles('Cable Lat Pulldown')!.indirect, ['biceps']);
  assert.equal(guessMuscles('Pec Deck')?.direct[0], 'chest');
  assert.equal(guessMuscles('Mystery'), null);
});
test('logged sets count full for the main mover and half for helpers, as a weekly rate', () => {
  const now = Date.parse('2026-12-24T12:00:00Z'),
    ago = (d: number) => new Date(now - d * 864e5).toISOString();
  let s = initialState();
  s = chooseWorkout(s, s.queue.find(q => q.templateId === 'push-a')!.id);
  const base = s.draft!,
    entry = (id: string, done: number) => ({
      ...base.entries[0],
      id: `${id}-${done}`,
      exerciseId: id,
      sets: Array.from({ length: 4 }, (_, i) => ({ id: `${id}${i}`, weight: 10, reps: 8, completed: i < done })),
    });
  const session = (d: number, entries: ReturnType<typeof entry>[]) => ({
    ...base,
    id: `s${d}`,
    completedAt: ago(d),
    entries,
  });
  const get = (r: ReturnType<typeof loggedVolume>, m: string) => r.rows.find(x => x.muscle === m)!.sets;
  s = { ...s, history: [session(2, [entry('ex-14', 3), entry('ex-15', 2)])] };
  const week = loggedVolume(s, 7, now);
  assert.equal(get(week, 'chest'), 3);
  assert.equal(get(week, 'triceps'), 3.5);
  assert.equal(get(week, 'front-delts'), 1.5);
  assert.equal(week.rows.length, muscles.length);
  assert.equal(get(loggedVolume(s, 28, now), 'chest'), 3, 'a new notebook is not diluted by weeks before it existed');
  s = { ...s, history: [...s.history, session(27, [entry('ex-14', 4)]), session(40, [entry('ex-14', 4)])] };
  assert.equal(get(loggedVolume(s, 28, now), 'chest'), 7 / 4);
  assert.equal(get(loggedVolume(s, 7, now), 'chest'), 3);
  s = updateExercise(s, 'ex-14', { muscles: { direct: [], indirect: [] } });
  const none = loggedVolume(s, 7, now);
  assert.equal(get(none, 'chest'), 0);
  assert.deepEqual(
    none.missing.map(e => e.id),
    ['ex-14'],
  );
  assert.deepEqual(
    loggedVolume(initialState(), 28, now).rows.filter(r => r.sets),
    [],
  );
});
test('a plan is counted at one day per calendar day, without optional exercises', () => {
  const s = initialState(),
    plan = allPlans(s)[0].days,
    r = plannedVolume(s, plan),
    get = (m: string) => r.rows.find(x => x.muscle === m)!.sets;
  const near = (m: string, n: number) => assert.ok(Math.abs(get(m) - n) < 1e-9, `${m} ${get(m)}`);
  near('chest', 9 * 0.7);
  near('hamstrings', 6 * 0.7);
  near('biceps', (6 + 12 * 0.5) * 0.7);
  near('side-delts', (6 + 1.5) * 0.7);
  assert.deepEqual(musclesOf(s.library[0]).direct, ['chest']);
});
// What a version before 2.3 does to a notebook when it saves it.
const strip = (s: AppState): AppState => {
  const { features, planId, planName, otherPlans, ...rest } = structuredClone(s);
  return { ...rest, library: rest.library.map(({ note, muscles: _, ...e }) => e) };
};
function rig(local: LocalRecord, cloud: CloudRecord) {
  let record = structuredClone(local),
    remote = structuredClone(cloud);
  const log = { reads: 0, writes: 0 };
  const sync = new NotebookSync(
    {
      read: async () => structuredClone(record),
      write: async r => {
        record = structuredClone(r);
      },
      lock: f => f(),
    },
    {
      revision: async () => remote.revision,
      read: async () => {
        log.reads++;
        return structuredClone(remote);
      },
      write: async (state, r) => {
        assert.equal(r, remote.revision);
        log.writes++;
        remote = { state: structuredClone(state), revision: r + 1 };
        return structuredClone(remote);
      },
    },
  );
  return {
    sync,
    log,
    get local() {
      return record;
    },
    get cloud() {
      return remote;
    },
    set cloud(v: CloudRecord) {
      remote = v;
    },
  };
}
test('an older device cannot erase notes or plans when it syncs', async () => {
  const full = updateExercise(upper(initialState()), 'ex-1', { note: 'keep me' }),
    r = rig({ state: full, base: full, revision: 4, dirty: false, lastSyncAt: null }, { state: full, revision: 4 });
  const old = strip(full);
  r.cloud = { state: { ...old, settings: { ...old.settings, sound: true } }, revision: 5 };
  await r.sync.sync();
  r.sync.stop();
  for (const s of [r.local.state, r.cloud.state]) {
    assert.equal(s.library[0].note, 'keep me');
    assert.equal(allPlans(s).length, 2);
    assert.equal(s.settings.sound, true);
  }
  assert.equal(r.log.writes, 1);
  await r.sync.sync();
  assert.equal(r.log.writes, 1);
});
test('a device that just updated picks up notes its old version had dropped', async () => {
  const full = updateExercise(upper(initialState()), 'ex-1', { note: 'keep me' }),
    old = strip(full),
    edited = { ...old, settings: { ...old.settings, vibration: true } };
  const r = rig({ state: edited, base: old, revision: 4, dirty: true, lastSyncAt: null }, { state: full, revision: 4 });
  await r.sync.sync();
  r.sync.stop();
  assert.equal(r.cloud.state.library[0].note, 'keep me');
  assert.equal(r.local.state.library[0].note, 'keep me');
  assert.equal(allPlans(r.cloud.state).length, 2);
  assert.equal(r.cloud.state.settings.vibration, true);
});
test('a notebook from before this version is upgraded once, then left alone', async () => {
  const old = strip(initialState()),
    r = rig({ state: old, base: old, revision: 4, dirty: false, lastSyncAt: null }, { state: old, revision: 4 });
  await r.sync.sync();
  assert.deepEqual([r.log.writes, r.cloud.state.features], [1, 1]);
  const reads = r.log.reads;
  await r.sync.sync();
  r.sync.stop();
  assert.deepEqual([r.log.writes, r.log.reads], [1, reads]);
});
test('plan edits on one device merge with notes on another; clearing plans carries over', () => {
  const base = upper(initialState()),
    merged = mergeNotebooks(base, updateExercise(base, 'ex-2', { note: 'a' }), deletePlan(base, 'p2'));
  assert.equal(merged.library[1].note, 'a');
  assert.equal(allPlans(merged).length, 1);
  const first = initialState(),
    { otherPlans, ...cleared } = base;
  assert.equal(allPlans(mergeNotebooks(base, base, cleared as AppState)).length, 1);
  assert.throws(
    () =>
      mergeNotebooks(first, upper(first), savePlan(first, { id: 'p9', name: 'Other', days: [day('push-a', 'ex-1')] })),
    SyncConflict,
  );
});

test('weight can switch between per hand and total across every logged session', () => {
  let s = initialState();
  const id = s.library.find(e => e.name === 'Overhead Shoulder Press')!.id;
  const item = s.queue.find(q =>
      s.templates.find(t => t.id === q.templateId)!.exercises.some(e => e.exerciseId === id),
    )!,
    dayId = overallPlan(s).find(d => d.templateId === item.templateId)!.id;
  for (let i = 0; i < 2; i++) {
    s = chooseWorkout(s, s.queue.find(q => q.templateId === item.templateId)?.id ?? restartPlan(s, dayId).queue[0].id);
    s = {
      ...s,
      draft: {
        ...s.draft!,
        entries: s.draft!.entries.map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, weight: 130, completed: true })) })),
      },
    };
    s = finishWorkout(s);
    if (!s.queue.some(q => q.templateId === item.templateId)) s = restartPlan(s, dayId);
  }
  // A merged duplicate keeps its own id in the log, and has to follow.
  const added = addExercise(s, 'Shoulder machine');
  s = setPerHand(added.state, added.id, true);
  s = {
    ...s,
    history: s.history.map((h, i) =>
      i ? h : { ...h, entries: h.entries.map(e => (e.exerciseId === id ? { ...e, exerciseId: added.id } : e)) },
    ),
  };
  s = mergeExercises(s, added.id, id);
  s = updateExercise(s, id, { note: 'seat 4' });
  s = chooseWorkout(s, s.queue.find(q => q.templateId === item.templateId)!.id);
  const mine = (x: typeof s) =>
    [...x.history, x.draft!].flatMap(h => h.entries).filter(e => [id, added.id].includes(e.exerciseId));
  assert.equal(mine(s).length, 3);
  assert.ok(mine(s).every(e => e.perHand));
  const next = setPerHand(s, id, false);
  assert.ok(mine(next).every(e => !e.perHand));
  assert.deepEqual(
    mine(next).map(e => e.sets),
    mine(s).map(e => e.sets),
  );
  assert.equal(next.library.find(e => e.id === id)!.note, 'seat 4');
  const others = (x: typeof s) => x.history.flatMap(h => h.entries).filter(e => ![id, added.id].includes(e.exerciseId));
  assert.deepEqual(others(next), others(s));
  assert.deepEqual(setPerHand(next, id, true), s);
  assert.deepEqual(parseState(JSON.parse(JSON.stringify(next))), JSON.parse(JSON.stringify(next)));
});
