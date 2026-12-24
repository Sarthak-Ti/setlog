/** The exercise library: names, notes, weight settings, merging and past results. */
import { muscles } from '../muscles.ts';
import { type AppState, type Exercise, type Session, type Template, uid } from './schema.ts';

export function canonicalExerciseId(state: Pick<AppState, 'library'>, id: string): string {
  const seen = new Set<string>();
  let current = id;
  while (true) {
    if (seen.has(current)) throw new Error('Exercise aliases contain a loop.');
    seen.add(current);
    const exercise = state.library.find(e => e.id === current);
    if (!exercise) throw new Error('An exercise is missing from the library.');
    if (!exercise.mergedInto) return current;
    current = exercise.mergedInto;
  }
}
export const activeExercises = (state: AppState) => state.library.filter(e => !e.mergedInto);
export function mergeExercises(state: AppState, sourceId: string, targetId: string): AppState {
  const source = state.library.find(e => e.id === sourceId),
    target = state.library.find(e => e.id === targetId);
  if (!source || !target || source.mergedInto || target.mergedInto || sourceId === targetId)
    throw new Error('Choose two different exercises.');
  if (source.perHand !== target.perHand)
    throw new Error(
      'These exercises use different weight conventions. Keep them separate until you have checked their logs.',
    );
  // Retain the source ID as an alias so old/offline history stays intact.
  const remap = (exercises: Template['exercises']) =>
    exercises
      .map(e => ({ ...e, exerciseId: canonicalExerciseId(next, e.exerciseId) }))
      .reduce<Template['exercises']>((all, e) => {
        const existing = all.find(x => x.exerciseId === e.exerciseId);
        if (existing) {
          existing.sets = Math.min(100, existing.sets + e.sets);
          existing.optional = existing.optional && e.optional;
        } else all.push({ ...e });
        return all;
      }, []);
  const next = { ...state, library: state.library.map(e => (e.id === sourceId ? { ...e, mergedInto: targetId } : e)) };
  // The kept exercise takes on the other one's note and, if it has none, its muscles.
  const note = [target.note, source.note].filter(Boolean).join('\n').slice(0, 500),
    muscles = target.muscles ?? source.muscles;
  next.library = next.library.map(e =>
    e.id === targetId ? { ...e, ...(note ? { note } : {}), ...(muscles ? { muscles } : {}) } : e,
  );
  return {
    ...next,
    templates: next.templates.map(t => ({ ...t, exercises: remap(t.exercises) })),
    ...(next.otherPlans
      ? {
          otherPlans: next.otherPlans.map(p => ({
            ...p,
            days: p.days.map(d => ({ ...d, exercises: remap(d.exercises) })),
          })),
        }
      : {}),
    ...(next.planDays ? { planDays: next.planDays.map(d => ({ ...d, exercises: remap(d.exercises) })) } : {}),
  };
}
const activeName = (state: AppState, name: string, except?: string) =>
  state.library.find(e => !e.mergedInto && e.id !== except && e.name.trim().toLowerCase() === name.toLowerCase());
/** Renaming fixes the name everywhere it was logged; merged entries keep their own names. */
export function renameExercise(state: AppState, id: string, name: string): AppState {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > 100) throw new Error('Use a name of 1–100 characters.');
  if (!state.library.some(e => e.id === id)) throw new Error('This exercise is no longer in your library.');
  if (activeName(state, clean, id)) throw new Error('Another exercise already has this name. Merge them instead.');
  const rename = (s: Session): Session =>
    s.entries.some(e => e.exerciseId === id)
      ? { ...s, entries: s.entries.map(e => (e.exerciseId === id ? { ...e, name: clean } : e)) }
      : s;
  return {
    ...state,
    library: state.library.map(e => (e.id === id ? { ...e, name: clean } : e)),
    draft: state.draft && rename(state.draft),
    history: state.history.map(rename),
  };
}
/** Why an exercise can't be deleted, or null when nothing refers to it. */
export function exerciseInUse(state: AppState, id: string): string | null {
  const is = (other: string) => canonicalExerciseId(state, other) === id,
    listed = (items: Template['exercises']) => items.some(e => is(e.exerciseId));
  if (state.history.some(s => s.entries.some(e => is(e.exerciseId)))) return 'It appears in your workout history.';
  if (state.draft?.entries.some(e => is(e.exerciseId))) return 'It is part of your current workout.';
  const template = state.templates.find(t => listed(t.exercises));
  if (template) return `It is part of the ${template.name} routine.`;
  const day = (state.planDays ?? []).findIndex(d => listed(d.exercises));
  if (day >= 0) return `It is part of day ${day + 1} of your plan.`;
  const other = (state.otherPlans ?? []).find(p => p.days.some(d => listed(d.exercises)));
  if (other) return `It is part of your ${other.name} plan.`;
  return null;
}
/** Notes and muscles belong to the exercise, so they show up in every workout. */
export function updateExercise(
  state: AppState,
  id: string,
  patch: Partial<Pick<Exercise, 'note' | 'muscles'>>,
): AppState {
  return {
    ...state,
    library: state.library.map(e => {
      if (e.id !== id) return e;
      const next = { ...e, ...patch };
      if ('note' in patch) next.note = patch.note?.trim().slice(0, 500) || undefined;
      return next;
    }),
  };
}
/** Whether weights are per hand or total, relabelled everywhere it was logged. The numbers stay as typed. */
export function setPerHand(state: AppState, id: string, perHand: boolean): AppState {
  const is = (other: string) => canonicalExerciseId(state, other) === id;
  const relabel = (s: Session): Session =>
    s.entries.some(e => is(e.exerciseId) && e.perHand !== perHand)
      ? { ...s, entries: s.entries.map(e => (is(e.exerciseId) ? { ...e, perHand } : e)) }
      : s;
  return {
    ...state,
    library: state.library.map(e => (is(e.id) ? { ...e, perHand } : e)),
    draft: state.draft && relabel(state.draft),
    history: state.history.map(relabel),
  };
}
/** Find an exercise by name, or add it to the library. */
export function addExercise(state: AppState, name: string): { state: AppState; id: string } {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!clean) throw new Error('Type a name for the exercise.');
  const found = state.library.find(e => e.name.toLowerCase() === clean.toLowerCase());
  if (found) return { state, id: canonicalExerciseId(state, found.id) };
  const exercise: Exercise = { id: uid(), name: clean, step: 5, perHand: false };
  return { state: { ...state, library: [...state.library, exercise] }, id: exercise.id };
}
export function deleteExercise(state: AppState, id: string): AppState {
  const reason = exerciseInUse(state, id);
  if (reason) throw new Error(reason);
  const library = state.library.filter(e => canonicalExerciseId(state, e.id) !== id);
  if (!library.length) throw new Error('Keep at least one exercise in your library.');
  return { ...state, library };
}
/** One pass over history for the library list. */
export function exerciseSummaries(
  state: AppState,
): Map<string, { sessions: number; last: string; lastWeight: number }> {
  const result = new Map<string, { sessions: number; last: string; lastWeight: number }>(),
    ids = new Map(state.library.map(e => [e.id, canonicalExerciseId(state, e.id)]));
  for (const session of state.history) {
    if (session.kind !== 'strength') continue;
    const top = new Map<string, number>();
    for (const e of session.entries)
      for (const s of e.sets)
        if (s.completed) {
          const id = ids.get(e.exerciseId)!;
          top.set(id, Math.max(top.get(id) ?? 0, s.weight ?? 0));
        }
    for (const [id, lastWeight] of top) {
      const seen = result.get(id);
      if (!seen) result.set(id, { sessions: 1, last: session.completedAt!, lastWeight });
      else {
        seen.sessions++;
        if (session.completedAt! > seen.last) {
          seen.last = session.completedAt!;
          seen.lastWeight = lastWeight;
        }
      }
    }
  }
  return result;
}
export function exerciseHistory(state: AppState, exerciseId: string) {
  const canonical = canonicalExerciseId(state, exerciseId);
  return state.history
    .filter(s => s.kind === 'strength')
    .flatMap(session => {
      const entries = session.entries.filter(e => canonicalExerciseId(state, e.exerciseId) === canonical);
      const sets = entries.flatMap(e => e.sets.filter(s => s.completed));
      if (!sets.length) return [];
      return [
        {
          session,
          entries,
          sets,
          weight: Math.max(...sets.map(s => s.weight ?? 0)),
          reps: sets.reduce((n, s) => n + (s.reps ?? 0), 0),
          volume: sets.reduce((n, s) => n + (s.weight ?? 0) * (s.reps ?? 0), 0),
        },
      ];
    })
    .sort((a, b) => b.session.completedAt!.localeCompare(a.session.completedAt!));
}
export function fuzzyMatch(name: string, query: string) {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const n = norm(name),
    q = norm(query);
  if (n.includes(q)) return true;
  let at = 0;
  for (const char of q) {
    at = n.indexOf(char, at);
    if (at < 0) return false;
    at++;
  }
  return true;
}
