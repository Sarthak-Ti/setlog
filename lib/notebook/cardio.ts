/** Cardio types and entries. */
import { cardioS, type AppState, type Session, uid } from './schema.ts';

export function validateCardio(input: Session['cardio']): Session['cardio'] {
  const result = cardioS.safeParse(input);
  if (!result.success)
    throw new Error(
      'Check your cardio values: duration and distance must be at most 10,000, and heart rate a whole number from 1–300.',
    );
  if (result.data.duration === null || result.data.duration <= 0)
    throw new Error('Enter a duration greater than 0 minutes (up to 10,000).');
  return result.data;
}
export const defaultActivities = ['Run', 'Elliptical'];
export const suggestedActivities = ['Bike', 'Rowing', 'Walk', 'Stair climber', 'Swim'];
/** The two standard types, then every other type already in the notebook, most recent first. */
export function cardioActivities(state: Pick<AppState, 'history' | 'draft'>): string[] {
  const names = [...defaultActivities];
  const add = (cardio?: Session['cardio']) => {
    if (cardio && !names.some(n => n.toLowerCase() === cardio.activity.toLowerCase())) names.push(cardio.activity);
  };
  if (state.draft?.kind === 'cardio') add(state.draft.cardio);
  add(state.draft?.extraCardio);
  for (const s of state.history) if (s.kind === 'cardio') add(s.cardio);
  return names;
}
/** An empty cardio entry, starting from the type used most recently. */
export function blankCardio(state: Pick<AppState, 'history' | 'settings'>): Session['cardio'] {
  return {
    activity: state.history.find(s => s.kind === 'cardio')?.cardio.activity ?? 'Run',
    duration: null,
    heartRate: null,
    distance: null,
    unit: state.settings.distanceUnit,
  };
}
/** An ordinary cardio history record: no queue, draft, or timer changes. */
export function addPostWorkoutCardio(
  state: AppState,
  workoutId: string,
  input: Session['cardio'],
  now = new Date().toISOString(),
): AppState {
  const parent = state.history.find(s => s.id === workoutId && s.kind === 'strength' && s.completedAt);
  if (!parent) throw new Error('Save your strength workout first.');
  if (state.history.some(s => s.afterWorkoutId === workoutId && s.kind === 'cardio')) return state;
  const cardio = validateCardio(input);
  const session: Session = {
    id: uid(),
    queueId: null,
    templateId: state.templates.find(t => t.kind === 'cardio')?.id ?? parent.templateId,
    name: `${parent.name.slice(0, 88)} · cardio`,
    kind: 'cardio',
    cycle: parent.cycle,
    startedAt: now,
    completedAt: now,
    entries: [],
    cardio,
    afterWorkoutId: parent.id,
    notes: '',
  };
  return {
    ...state,
    history: [session, ...state.history].sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)),
  };
}
