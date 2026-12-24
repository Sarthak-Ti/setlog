/** Logged sessions. */
import { parseState } from './backup.ts';
import { addPostWorkoutCardio, validateCardio } from './cardio.ts';
import { sessionS, type AppState, type Session } from './schema.ts';
import { refreshIdleDraft } from './today.ts';

export function updateSavedSession(
  state: AppState,
  original: Session,
  edited: Session,
  extra?: Session['cardio'] | null,
  originalExtra?: Session,
): AppState {
  const current = state.history.find(s => s.id === original.id);
  const same = (a: Session | undefined, b: Session | undefined) =>
    JSON.stringify(a && sessionS.parse(a)) === JSON.stringify(b && sessionS.parse(b));
  if (!current || !same(current, original))
    throw new Error('This workout changed elsewhere. Close it and reopen the latest version before editing.');
  const saved = sessionS.parse({
    ...current,
    entries: edited.entries,
    cardio: edited.cardio,
    notes: edited.notes,
    completedAt: edited.completedAt,
  });
  const shift = new Date(saved.completedAt!).getTime() - new Date(current.completedAt!).getTime();
  const shifted = (iso: string | null) => iso && new Date(new Date(iso).getTime() + shift).toISOString();
  if (shift) {
    if (new Date(saved.completedAt!).getTime() > Date.now()) throw new Error('Choose today or an earlier date.');
    saved.startedAt = shifted(current.startedAt);
  }
  if (saved.kind === 'strength' && !setCount(saved))
    throw new Error('Keep at least one completed set in a saved workout.');
  if (saved.kind === 'cardio') saved.cardio = validateCardio(saved.cardio);
  let next = { ...state, history: state.history.map(s => (s.id === saved.id ? saved : s)) };
  if (saved.kind === 'strength' && extra !== undefined) {
    const existing = state.history.find(s => s.kind === 'cardio' && s.afterWorkoutId === saved.id);
    if (!same(existing, originalExtra))
      throw new Error('This workout’s cardio changed elsewhere. Close and reopen it before editing.');
    if (extra) {
      const cardio = validateCardio(extra);
      next = existing
        ? { ...next, history: next.history.map(s => (s.id === existing.id ? { ...s, cardio } : s)) }
        : addPostWorkoutCardio(next, saved.id, cardio, saved.completedAt!);
    } else if (existing) next = { ...next, history: next.history.filter(s => s.id !== existing.id) };
  }
  if (shift)
    next = {
      ...next,
      history: next.history
        .map(s =>
          s.afterWorkoutId === saved.id && state.history.some(h => h.id === s.id)
            ? { ...s, startedAt: shifted(s.startedAt), completedAt: shifted(s.completedAt) }
            : s,
        )
        .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)),
    };
  return refreshIdleDraft(parseState(next));
}
/** Remove a logged session, along with any cardio saved with it. The queue is unchanged. */
export function deleteSession(state: AppState, id: string): AppState {
  if (!state.history.some(s => s.id === id)) throw new Error('This workout has already been removed.');
  return refreshIdleDraft({ ...state, history: state.history.filter(s => s.id !== id && s.afterWorkoutId !== id) });
}
export function setCount(s: Session) {
  return s.entries.reduce((n, e) => n + e.sets.filter(s => s.completed).length, 0);
}
export function volume(s: Session) {
  return s.entries.reduce(
    (n, e) => n + e.sets.filter(s => s.completed).reduce((a, s) => a + (s.weight ?? 0) * (s.reps ?? 0), 0),
    0,
  );
}
