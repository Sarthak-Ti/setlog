/** The workout in progress, from its first suggestion to being finished. */
import { addPostWorkoutCardio, blankCardio, validateCardio } from './cardio.ts';
import { canonicalExerciseId } from './exercises.ts';
import { overallPlan, queuePlanDay } from './plans.ts';
import { move } from './queue.ts';
import { type AppState, type Entry, type QueueItem, type Session, uid } from './schema.ts';

/** Rebuild an untouched next workout so its suggestions match edited history. */
export function refreshIdleDraft(state: AppState): AppState {
  const draft = state.draft;
  if (!draft || draft.startedAt || draft.entries.some(e => e.sets.some(s => s.completed))) return state;
  const item = state.queue.find(q => q.id === draft.queueId);
  if (!item) return state;
  const fresh = makeDraft(state, item),
    content = (s: Session) =>
      JSON.stringify([
        s.name,
        s.planDayId,
        s.cardio,
        s.entries.map(e => [e.exerciseId, e.name, e.step, e.perHand, e.sets.map(x => [x.weight, x.reps])]),
      ]);
  return content(fresh) === content(draft) ? state : { ...state, draft: fresh };
}
export function lastEntry(
  state: AppState,
  exerciseId: string,
  templateId: string,
): { entry: Entry; session: Session } | null {
  const canonical = canonicalExerciseId(state, exerciseId);
  const find = (same: boolean) => {
    for (const session of state.history) {
      if (same && session.templateId !== templateId) continue;
      const entry = session.entries.find(
        e => canonicalExerciseId(state, e.exerciseId) === canonical && e.sets.some(s => s.completed),
      );
      if (entry) return { entry, session };
    }
    return null;
  };
  return find(true) ?? find(false);
}
export function makeEntry(state: AppState, exerciseId: string, templateId: string, count?: number): Entry {
  exerciseId = canonicalExerciseId(state, exerciseId);
  const ex = state.library.find(e => e.id === exerciseId)!;
  const previous = lastEntry(state, exerciseId, templateId)?.entry.sets.filter(s => s.completed);
  const target = count ?? previous?.length ?? 3;
  return {
    id: uid(),
    exerciseId,
    name: ex.name,
    step: ex.step,
    perHand: ex.perHand,
    sets: Array.from({ length: target }, (_, i) => {
      const last = previous?.[i] ?? previous?.at(-1);
      return { id: uid(), weight: last?.weight ?? null, reps: last?.reps ?? 8, completed: false };
    }),
  };
}
export function resizeSets(entry: Entry, count: number): Entry {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('Choose between 1 and 100 sets.');
  if (count <= entry.sets.length) return { ...entry, sets: entry.sets.slice(0, count) };
  const last = entry.sets.at(-1);
  return {
    ...entry,
    sets: [
      ...entry.sets,
      ...Array.from({ length: count - entry.sets.length }, () => ({
        id: uid(),
        weight: last?.weight ?? null,
        reps: last?.reps ?? 8,
        completed: false,
      })),
    ],
  };
}
/** Carry suggestions forward, preserving weights explicitly entered this session. */
export function toggleCompletedSet(entry: Entry, setId: string): Entry {
  const at = entry.sets.findIndex(s => s.id === setId);
  if (at < 0) return entry;
  const current = entry.sets[at];
  if (!current.completed && (current.weight === null || current.reps === null))
    throw new Error('Enter a weight and reps first. Use 0 lbs for unweighted sets.');
  const next = current.completed ? -1 : entry.sets.findIndex((s, i) => i > at && !s.completed);
  return {
    ...entry,
    sets: entry.sets.map((s, i) =>
      i === at
        ? { ...s, completed: !s.completed }
        : i === next && !s.weightEdited
          ? { ...s, weight: current.weight }
          : s,
    ),
  };
}
export function makeDraft(state: AppState, item: QueueItem): Session {
  const t = state.templates.find(t => t.id === item.templateId)!;
  const day = queuePlanDay(state, item),
    exercises = day?.exercises ?? t.exercises;
  return {
    id: uid(),
    queueId: item.id,
    templateId: t.id,
    name: t.name,
    kind: t.kind,
    cycle: item.cycle,
    ...(day ? { planDayId: day.id } : {}),
    startedAt: null,
    completedAt: null,
    entries: exercises.filter(e => !e.optional).map(e => makeEntry(state, e.exerciseId, t.id, e.sets)),
    cardio: blankCardio(state),
    notes: '',
  };
}
/** Viewing a queued day never changes the current session or cycle. */
export function viewWorkout(state: AppState, queueId: string | null): Session | null {
  if (!queueId || queueId === state.draft?.queueId) return state.draft;
  const item = state.queue.find(q => q.id === queueId);
  return item ? makeDraft(state, item) : state.draft;
}
export function chooseWorkout(state: AppState, queueId: string): AppState {
  const idx = state.queue.findIndex(q => q.id === queueId);
  if (idx < 0) return state;
  const queue = move(state.queue, idx, 0);
  return {
    ...state,
    queue,
    draft: makeDraft({ ...state, queue }, queue[0]),
    timer: { ...state.timer, endsAt: null, pausedRemaining: null },
  };
}
export function finishWorkout(state: AppState, now = new Date().toISOString()): AppState {
  const draft = state.draft;
  if (!draft) throw new Error('No workout to finish.');
  if (draft.kind === 'strength' && !draft.entries.some(e => e.sets.some(s => s.completed)))
    throw new Error('Complete at least one set first.');
  if (draft.kind === 'cardio' && !(draft.cardio.duration && draft.cardio.duration > 0))
    throw new Error('Add your cardio duration first.');
  for (const e of draft.entries)
    for (const s of e.sets)
      if (s.completed && (s.weight === null || s.reps === null || s.reps < 1))
        throw new Error('Completed sets need a weight and reps. Use 0 lbs for unweighted sets.');
  let queue = state.queue.filter(q => q.id !== draft.queueId),
    cycle = state.cycle;
  if (draft.extraCardio) validateCardio(draft.extraCardio);
  if (!queue.length) {
    cycle++;
    queue = overallPlan(state).map(day => ({ id: uid(), templateId: day.templateId, planDayId: day.id, cycle }));
  }
  const { extraCardio, ...saved } = draft;
  let next: AppState = {
    ...state,
    queue,
    cycle,
    history: [{ ...saved, startedAt: draft.startedAt ?? now, completedAt: now }, ...state.history],
    timer: { ...state.timer, endsAt: null, pausedRemaining: null },
    draft: null,
  };
  if (draft.kind === 'strength' && extraCardio) next = addPostWorkoutCardio(next, draft.id, extraCardio, now);
  next.draft = makeDraft(next, queue[0]);
  return next;
}
export function takeExtraRest(state: AppState): AppState {
  const now = new Date().toISOString(),
    day = (iso: string) => new Date(iso).toLocaleDateString();
  if (
    state.history.some(s => s.queueId === null && s.kind === 'rest' && s.completedAt && day(s.completedAt) === day(now))
  )
    return state;
  const s: Session = {
    id: uid(),
    queueId: null,
    templateId: 'rest',
    name: 'Extra rest',
    kind: 'rest',
    cycle: state.cycle,
    startedAt: now,
    completedAt: now,
    entries: [],
    cardio: { activity: 'Run', duration: null, heartRate: null, distance: null, unit: state.settings.distanceUnit },
    notes: 'Queue paused',
  };
  return { ...state, history: [s, ...state.history] };
}
