/** The upcoming workouts in this cycle, and the saved workouts they come from. */
import { guessMuscles, muscleName } from '../muscles.ts';
import { fuzzyMatch } from './exercises.ts';
import { type AppState, type QueueItem, type Template, uid } from './schema.ts';
import { makeDraft } from './today.ts';

export function addQueueSession(
  queue: QueueItem[],
  templateId: string,
  cycle: number,
  afterIndex = queue.length - 1,
): QueueItem[] {
  if (queue.length >= 100) throw new Error('A cycle can contain up to 100 sessions.');
  if (afterIndex < -1 || afterIndex >= queue.length) throw new Error('Choose a valid session position.');
  return [...queue.slice(0, afterIndex + 1), { id: uid(), templateId, cycle }, ...queue.slice(afterIndex + 1)];
}
export function applyCycleEdits(state: AppState, queue: QueueItem[]): AppState {
  if (queue.length > 100) throw new Error('A cycle can contain up to 100 sessions.');
  if (
    new Set(queue.map(q => q.id)).size !== queue.length ||
    queue.some(q => !state.templates.some(t => t.id === q.templateId) || q.cycle !== state.cycle)
  )
    throw new Error('Invalid cycle sessions.');
  if (state.draft?.startedAt && queue.some(q => q.id === state.draft!.queueId) && queue[0].id !== state.draft.queueId)
    throw new Error('Keep the active workout first, or remove it from this cycle.');
  const next = { ...state, queue };
  if (queue[0]?.id === state.draft?.queueId) return next;
  return {
    ...next,
    draft: queue.length ? makeDraft(next, queue[0]) : null,
    timer: { ...state.timer, endsAt: null, pausedRemaining: null },
  };
}
export function move<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}
export function appendWorkout(state: AppState, templateId: string, afterIndex = state.queue.length - 1): AppState {
  if (!state.templates.some(t => t.id === templateId)) throw new Error('Choose a saved workout.');
  return applyCycleEdits(state, addQueueSession(state.queue, templateId, state.cycle, afterIndex));
}
export function removeQueueWorkout(state: AppState, queueId: string): AppState {
  return applyCycleEdits(
    state,
    state.queue.filter(q => q.id !== queueId),
  );
}
export function createWorkoutTemplate(state: AppState, name: string, exerciseIds: string[]): AppState {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > 100) throw new Error('Give your workout a name of 1–100 characters.');
  if (state.templates.some(t => t.name.trim().toLowerCase() === clean.toLowerCase()))
    throw new Error('A workout with this name is already saved.');
  if (state.templates.length >= 100) throw new Error('Your library can contain up to 100 workouts.');
  const selected = [...new Set(exerciseIds)];
  if (!selected.length || selected.length > 100) throw new Error('Select at least one exercise, up to 100.');
  if (selected.some(id => !state.library.some(e => e.id === id)))
    throw new Error('An exercise could not be found in your library.');
  const main = [
    ...new Set(
      selected.flatMap(id => {
        const e = state.library.find(e => e.id === id)!;
        return (e.muscles ?? guessMuscles(e.name))?.direct.map(m => muscleName[m]) ?? [];
      }),
    ),
  ]
    .slice(0, 3)
    .join(' · ');
  const template: Template = {
    id: uid(),
    name: clean,
    kind: 'strength',
    focus: main || `${selected.length} exercises`,
    exercises: selected.map(exerciseId => ({ exerciseId, sets: 3, optional: false })),
  };
  return { ...state, templates: [...state.templates, template] };
}
export function rankedWorkouts(templates: Template[], query: string): Template[] {
  const q = query.trim().toLowerCase();
  if (!q) return templates;
  const score = (name: string) => {
    const n = name.toLowerCase();
    if (n === q) return 0;
    if (n.startsWith(q)) return 10 + n.length / 1000;
    if (n.split(/\s+/).some(w => w.startsWith(q))) return 20 + n.length / 1000;
    const at = n.indexOf(q);
    if (at >= 0) return 30 + at / 100;
    if (fuzzyMatch(n, q)) return 40 + n.length / 1000;
    return Infinity;
  };
  return templates
    .map((t, i) => ({ t, i, score: score(t.name) }))
    .filter(x => Number.isFinite(x.score))
    .sort((a, b) => a.score - b.score || a.i - b.i)
    .map(x => x.t);
}
