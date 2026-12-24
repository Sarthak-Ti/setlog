import { parseState, type AppState } from './workouts.ts';
export class SyncConflict extends Error {
  sections: string[];
  constructor(sections: string[]) {
    super('Both devices changed ' + sections.join(', '));
    this.sections = sections;
  }
}
// JSON object field order can change after schema parsing or a cloud round trip.
// Only values and array order represent notebook edits.
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b))
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => equal(v, b[i]));
  const left = a as Record<string, unknown>,
    right = b as Record<string, unknown>;
  const keys = Object.keys(left).filter(k => left[k] !== undefined),
    other = Object.keys(right).filter(k => right[k] !== undefined);
  return keys.length === other.length && keys.every(k => Object.hasOwn(right, k) && equal(left[k], right[k]));
}
function value<T>(base: T, local: T, remote: T, label: string): T {
  if (equal(local, remote) || equal(base, remote)) return local;
  if (equal(base, local)) return remote;
  throw new SyncConflict([label]);
}
function records<T extends { id: string }>(base: T[], local: T[], remote: T[], label: string): T[] {
  const b = new Map(base.map(x => [x.id, x])),
    l = new Map(local.map(x => [x.id, x])),
    r = new Map(remote.map(x => [x.id, x]));
  const result: T[] = [];
  for (const id of new Set([...local.map(x => x.id), ...remote.map(x => x.id), ...base.map(x => x.id)])) {
    const item = value(b.get(id), l.get(id), r.get(id), label);
    if (item) result.push(item);
  }
  return result;
}
/**
 * Versions before 2.3 drop fields they don't know when they save. If one of them wrote the
 * cloud copy, put those fields back from the last copy this device synced.
 */
export function restoreDropped(base: AppState | null, remote: AppState): AppState {
  if (!base?.features || remote.features) return remote;
  const known = new Map(base.library.map(e => [e.id, e])),
    ids = new Set(remote.library.map(e => e.id)),
    templates = new Set(remote.templates.map(t => t.id));
  const otherPlans = base.otherPlans
    ?.map(p => ({
      ...p,
      days: p.days
        .filter(d => templates.has(d.templateId))
        .map(d => ({ ...d, exercises: d.exercises.filter(e => ids.has(e.exerciseId)) })),
    }))
    .filter(p => p.days.length);
  return {
    ...remote,
    features: base.features,
    planId: base.planId,
    planName: base.planName,
    otherPlans,
    library: remote.library.map(e => {
      const old = known.get(e.id);
      return old ? { ...e, note: old.note, muscles: old.muscles } : e;
    }),
  };
}
export function mergeNotebooks(base: AppState | null, local: AppState, remote: AppState): AppState {
  if (!base) {
    if (equal(local, remote)) return local;
    throw new SyncConflict(['this notebook']);
  }
  const active = (s: AppState) => ({ queue: s.queue, cycle: s.cycle, draft: s.draft });
  const current = value(active(base), active(local), active(remote), 'the current workout or queue');
  // Every key is listed, so taking one side also takes the fields it has cleared.
  const plan = (s: AppState) => ({
    defaultOrder: s.defaultOrder,
    planDays: s.planDays,
    planId: s.planId,
    planName: s.planName,
    otherPlans: s.otherPlans,
  });
  const split = value(plan(base), plan(local), plan(remote), 'the overall plan');
  const settings = { ...local.settings };
  for (const key of Object.keys(settings) as (keyof typeof settings)[]) {
    (settings as Record<string, unknown>)[key] = value(
      base.settings[key],
      local.settings[key],
      remote.settings[key],
      'settings',
    );
  }
  const merged: AppState = {
    ...local,
    ...current,
    settings,
    library: records(base.library, local.library, remote.library, 'the exercise library'),
    templates: records(base.templates, local.templates, remote.templates, 'saved routines'),
    ...split,
    history: records(base.history, local.history, remote.history, 'a completed workout').sort(
      (a, b) => b.completedAt!.localeCompare(a.completedAt!) || a.id.localeCompare(b.id),
    ),
    // Rest timers are transient and stay with this device.
    timer: local.timer,
  };
  for (const key of ['planDays', 'planId', 'planName', 'otherPlans'] as const)
    if (merged[key] === undefined) delete merged[key];
  return parseState(merged);
}
