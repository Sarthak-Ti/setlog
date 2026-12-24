import { muscles, guessMuscles, type Muscle, type MuscleMap } from './muscles.ts';
import { canonicalExerciseId, type AppState, type Exercise, type PlanDay } from './workouts.ts';

export type MuscleRow = {
  muscle: Muscle;
  sets: number;
  from: { id: string; name: string; sets: number; half: boolean }[];
};
export type MuscleReport = {
  rows: MuscleRow[];
  /** Exercises that can't be counted until their muscles are chosen. */ missing: Exercise[];
};
export const musclesOf = (exercise: Pick<Exercise, 'name' | 'muscles'>): MuscleMap =>
  exercise.muscles ?? guessMuscles(exercise.name) ?? { direct: [], indirect: [] };

function report(state: AppState, sets: Map<string, number>, perWeek: number): MuscleReport {
  const rows = new Map<Muscle, MuscleRow>(muscles.map(muscle => [muscle, { muscle, sets: 0, from: [] }])),
    missing: Exercise[] = [];
  for (const [id, count] of sets) {
    const exercise = state.library.find(e => e.id === id)!,
      { direct, indirect } = musclesOf(exercise);
    if (!direct.length && !indirect.length) {
      missing.push(exercise);
      continue;
    }
    const add = (muscle: Muscle, half: boolean) => {
      const row = rows.get(muscle)!,
        n = count * perWeek * (half ? 0.5 : 1);
      row.sets += n;
      row.from.push({ id, name: exercise.name, sets: n, half });
    };
    direct.forEach(m => add(m, false));
    indirect.forEach(m => {
      if (!direct.includes(m)) add(m, true);
    });
  }
  const all = [...rows.values()];
  all.forEach(r => r.from.sort((a, b) => b.sets - a.sets));
  return { rows: all.sort((a, b) => b.sets - a.sets), missing };
}
const DAY = 86400000;
/**
 * Completed sets over the last `days` days, as a weekly rate. A rolling split doesn't line
 * up with calendar weeks, so longer windows are averaged. A new notebook is averaged over
 * the days it has, and never less than a week.
 */
export function loggedVolume(state: AppState, days: number, now = Date.now()): MuscleReport {
  const sets = new Map<string, number>(),
    times = state.history.filter(s => s.kind === 'strength').map(s => Date.parse(s.completedAt!));
  const span = Math.min(days, Math.max(7, Math.ceil((now - times.reduce((a, b) => Math.min(a, b), now)) / DAY)));
  for (const s of state.history) {
    if (s.kind !== 'strength' || Date.parse(s.completedAt!) <= now - days * DAY) continue;
    for (const e of s.entries) {
      const n = e.sets.filter(x => x.completed).length;
      if (!n) continue;
      const id = canonicalExerciseId(state, e.exerciseId);
      sets.set(id, (sets.get(id) ?? 0) + n);
    }
  }
  return report(state, sets, 7 / span);
}
/** What a plan adds up to per week when you do one of its days each day. */
export function plannedVolume(state: AppState, days: PlanDay[]): MuscleReport {
  const sets = new Map<string, number>();
  for (const d of days) {
    if (state.templates.find(t => t.id === d.templateId)?.kind !== 'strength') continue;
    for (const e of d.exercises)
      if (!e.optional) {
        const id = canonicalExerciseId(state, e.exerciseId);
        sets.set(id, (sets.get(id) ?? 0) + e.sets);
      }
  }
  return report(state, sets, days.length ? 7 / days.length : 0);
}
