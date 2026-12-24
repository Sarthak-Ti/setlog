/** Training plans: the days that fill the queue. */
import { parseState } from './backup.ts';
import { canonicalExerciseId } from './exercises.ts';
import { planDayS, planS, type AppState, type Plan, type PlanDay, type QueueItem, uid } from './schema.ts';
import { makeDraft, refreshIdleDraft } from './today.ts';
import { z } from 'zod';

export function overallPlan(state: AppState): PlanDay[] {
  return (
    state.planDays ??
    state.defaultOrder.map((templateId, i) => ({
      id: `plan-${i + 1}`,
      templateId,
      exercises: state.templates.find(t => t.id === templateId)!.exercises,
    }))
  );
}
/** Every saved plan. The first one is in use and fills the queue; the rest wait in `otherPlans`. */
export function allPlans(state: AppState): Plan[] {
  return [
    { id: state.planId ?? 'plan', name: state.planName ?? 'My plan', days: overallPlan(state) },
    ...(state.otherPlans ?? []),
  ];
}
export const freshDays = (days: PlanDay[]): PlanDay[] => structuredClone(days).map(d => ({ ...d, id: uid() }));
const checkPlan = (state: AppState, input: Plan): Plan => {
  const parsed = planS.safeParse({ ...input, name: input.name.trim().replace(/\s+/g, ' ') });
  if (!parsed.success)
    throw new Error(
      input.days.length ? 'Give your plan a name of 1–100 characters.' : 'Add at least one day to your plan.',
    );
  const plan = parsed.data;
  if (allPlans(state).some(p => p.id !== plan.id && p.name.toLowerCase() === plan.name.toLowerCase()))
    throw new Error('Another plan already has this name.');
  if (
    plan.days.some(
      d => state.templates.find(t => t.id === d.templateId)?.kind === 'strength' && !d.exercises.some(e => !e.optional),
    )
  )
    throw new Error('Every strength day needs at least one non-optional exercise.');
  return plan;
};
/** Add a plan, or save changes to one. Your queue only changes when you edit the plan in use. */
export function savePlan(state: AppState, input: Plan): AppState {
  const plan = checkPlan(state, input),
    [current, ...others] = allPlans(state);
  if (plan.id === current.id) return { ...saveOverallPlan(state, plan.days), planId: plan.id, planName: plan.name };
  if (!others.some(p => p.id === plan.id) && others.length >= 50) throw new Error('You can save up to 50 plans.');
  return parseState({
    ...state,
    otherPlans: others.some(p => p.id === plan.id) ? others.map(p => (p.id === plan.id ? plan : p)) : [...others, plan],
  });
}
/** Swap a saved plan in. The queue still holds the old plan's days until `restartPlan` runs. */
export function usePlan(state: AppState, id: string): AppState {
  const [current, ...others] = allPlans(state);
  if (id === current.id) return state;
  const plan = others.find(p => p.id === id);
  if (!plan) throw new Error('This plan is no longer saved.');
  return {
    ...state,
    planId: plan.id,
    planName: plan.name,
    planDays: plan.days,
    defaultOrder: plan.days.map(d => d.templateId),
    otherPlans: [current, ...others.filter(p => p.id !== id)],
  };
}
export function deletePlan(state: AppState, id: string): AppState {
  const [current, ...others] = allPlans(state);
  if (id === current.id) throw new Error('Switch to another plan before deleting this one.');
  return { ...state, otherPlans: others.filter(p => p.id !== id) };
}
export function queuePlanDay(state: AppState, item: QueueItem): PlanDay | undefined {
  const days = overallPlan(state);
  if (item.planDayId) return days.find(d => d.id === item.planDayId && d.templateId === item.templateId);
  const matches = days.filter(d => d.templateId === item.templateId);
  return matches.length === 1 ? matches[0] : undefined;
}
export function saveOverallPlan(state: AppState, input: PlanDay[]): AppState {
  const days = z.array(planDayS).min(1).max(100).parse(input);
  if (
    days.some(
      d => state.templates.find(t => t.id === d.templateId)?.kind === 'strength' && !d.exercises.some(e => !e.optional),
    )
  )
    throw new Error('Every strength day needs at least one non-optional exercise.');
  const next = parseState({ ...state, planDays: days, defaultOrder: days.map(d => d.templateId) });
  // An active session is a snapshot; only unstarted sessions take plan edits.
  return refreshIdleDraft(next);
}
export function saveDraftRoutine(state: AppState): AppState {
  const draft = state.draft;
  if (!draft || draft.kind !== 'strength') throw new Error('Open a strength workout first.');
  const template = state.templates.find(t => t.id === draft.templateId)!;
  const day = state.queue.find(q => q.id === draft.queueId),
    planDay = day ? queuePlanDay(state, day) : undefined;
  const exercises = [
    ...draft.entries.map(e => ({
      exerciseId: canonicalExerciseId(state, e.exerciseId),
      sets: e.sets.length,
      optional: false,
    })),
    ...(planDay?.exercises ?? template.exercises).filter(
      e =>
        e.optional &&
        !draft.entries.some(a => canonicalExerciseId(state, a.exerciseId) === canonicalExerciseId(state, e.exerciseId)),
    ),
  ];
  return {
    ...state,
    templates: state.templates.map(t => (t.id === template.id ? { ...t, exercises } : t)),
    ...(state.planDays ? { planDays: state.planDays.map(d => (d.id === planDay?.id ? { ...d, exercises } : d)) } : {}),
  };
}
export function restartPlan(state: AppState, dayId: string): AppState {
  const days = overallPlan(state),
    at = days.findIndex(d => d.id === dayId);
  if (at < 0) throw new Error('Choose a day in your plan.');
  const cycle = state.cycle + 1,
    queue = days.slice(at).map(d => ({ id: uid(), templateId: d.templateId, planDayId: d.id, cycle }));
  const next = {
    ...state,
    cycle,
    queue,
    draft: null,
    timer: { ...state.timer, endsAt: null, pausedRemaining: null },
  } as AppState;
  next.draft = makeDraft(next, queue[0]);
  return next;
}
