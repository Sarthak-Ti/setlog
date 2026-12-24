/** Opening notebooks saved by any version, and exporting them. */
import { canonicalExerciseId } from './exercises.ts';
import { allPlans } from './plans.ts';
import { stateSchema, type AppState } from './schema.ts';
import { makeDraft } from './today.ts';
import { z } from 'zod';

export function parseState(value: unknown): AppState {
  const state = stateSchema.parse(value),
    libIds = new Set(state.library.map(e => e.id)),
    templateIds = new Set(state.templates.map(t => t.id));
  if (
    libIds.size !== state.library.length ||
    templateIds.size !== state.templates.length ||
    new Set(state.queue.map(q => q.id)).size !== state.queue.length
  )
    throw new Error('Duplicate identifiers in backup.');
  if (
    state.defaultOrder.some(id => !templateIds.has(id)) ||
    state.queue.some(q => !templateIds.has(q.templateId)) ||
    state.templates.some(t => t.exercises.some(e => !libIds.has(e.exerciseId)))
  )
    throw new Error('Backup contains missing exercise or routine references.');
  for (const ex of state.library) canonicalExerciseId(state, ex.id);
  if (
    state.planDays &&
    (new Set(state.planDays.map(d => d.id)).size !== state.planDays.length ||
      state.planDays.some(d => !templateIds.has(d.templateId) || d.exercises.some(e => !libIds.has(e.exerciseId))) ||
      JSON.stringify(state.planDays.map(d => d.templateId)) !== JSON.stringify(state.defaultOrder))
  )
    throw new Error('The saved overall plan is invalid.');
  const others = state.otherPlans ?? [];
  if (
    new Set(allPlans(state).map(p => p.id)).size !== others.length + 1 ||
    others.some(
      p =>
        new Set(p.days.map(d => d.id)).size !== p.days.length ||
        p.days.some(d => !templateIds.has(d.templateId) || d.exercises.some(e => !libIds.has(e.exerciseId))),
    )
  )
    throw new Error('A saved plan is invalid.');
  if (state.draft && !state.queue.some(q => q.id === state.draft!.queueId && q.templateId === state.draft!.templateId))
    throw new Error('The saved workout is missing from the queue.');
  for (const session of [...state.history, ...(state.draft ? [state.draft] : [])]) {
    if (!templateIds.has(session.templateId) || session.entries.some(e => !libIds.has(e.exerciseId)))
      throw new Error('Workout references are incomplete.');
    if (session.entries.some(e => e.sets.some(s => s.completed && (s.weight === null || s.reps === null))))
      throw new Error('A completed set has missing values.');
  }
  if (state.history.some(s => !s.completedAt) || (state.draft && state.draft.completedAt))
    throw new Error('Invalid workout completion state.');
  if (!state.draft && state.queue.length) state.draft = makeDraft(state, state.queue[0]);
  return state;
}
export function parseBackup(text: string): AppState {
  const backup = z
    .object({ format: z.literal('setlog'), version: z.literal(1), data: z.unknown() })
    .parse(JSON.parse(text));
  return parseState(backup.data);
}
export function backupJSON(state: AppState) {
  return JSON.stringify({ format: 'setlog', version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2);
}
export function historyCSV(state: AppState) {
  const rows: unknown[][] = [
    [
      'date',
      'workout',
      'type',
      'exercise',
      'set',
      'weight_lbs',
      'reps',
      'completed',
      'per_hand',
      'duration_min',
      'avg_hr',
      'distance',
      'distance_unit',
      'notes',
    ],
  ];
  for (const s of state.history) {
    if (s.kind === 'strength')
      for (const e of s.entries)
        e.sets.forEach((set, i) =>
          rows.push([
            s.completedAt,
            s.name,
            s.kind,
            e.name,
            i + 1,
            set.weight,
            set.reps,
            set.completed,
            e.perHand,
            '',
            '',
            '',
            '',
            s.notes,
          ]),
        );
    else
      rows.push([
        s.completedAt,
        s.name,
        s.kind,
        s.kind === 'cardio' ? s.cardio.activity : '',
        '',
        '',
        '',
        '',
        '',
        s.cardio.duration,
        s.cardio.heartRate,
        s.cardio.distance,
        s.cardio.unit,
        s.notes,
      ]);
  }
  return rows
    .map(row =>
      row
        .map(v => {
          let text = String(v ?? '');
          if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
          return '"' + text.replaceAll('"', '""') + '"';
        })
        .join(','),
    )
    .join('\r\n');
}
