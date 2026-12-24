/** The shape of a notebook. Anything loaded, imported or synced is checked against it. */
import { muscles } from '../muscles.ts';
import { z } from 'zod';

const idS = z.string().min(1).max(100),
  nameS = z.string().trim().min(1).max(100),
  num = z.number().finite().min(0).max(10000).nullable();
const exerciseS = z.object({
  id: idS,
  name: nameS,
  step: z.number().positive().max(100),
  perHand: z.boolean(),
  mergedInto: idS.optional(),
  note: z.string().max(500).optional(),
  muscles: z
    .object({ direct: z.array(z.enum(muscles)).max(20), indirect: z.array(z.enum(muscles)).max(20) })
    .optional(),
});
const setS = z.object({
  id: idS,
  weight: num,
  reps: z.number().int().min(1).max(1000).nullable(),
  completed: z.boolean(),
  weightEdited: z.boolean().optional(),
});
const entryS = z.object({
  id: idS,
  exerciseId: idS,
  name: nameS,
  step: z.number().positive().max(100),
  perHand: z.boolean(),
  sets: z.array(setS).max(100),
});
export const CARDIO_FOCUS = 'Run, elliptical, or any cardio';
const templateS = z.object({
  id: idS,
  name: nameS,
  kind: z.enum(['strength', 'cardio', 'rest']),
  focus: z
    .string()
    .max(200)
    .transform(text => (text === 'Run or Zone 2 elliptical' ? CARDIO_FOCUS : text)),
  exercises: z
    .array(z.object({ exerciseId: idS, sets: z.number().int().min(1).max(100), optional: z.boolean() }))
    .max(100),
});
export const planDayS = z.object({ id: idS, templateId: idS, exercises: templateS.shape.exercises });
export const planS = z.object({ id: idS, name: nameS, days: z.array(planDayS).min(1).max(100) });
const queueS = z.object({ id: idS, templateId: idS, cycle: z.number().int().positive(), planDayId: idS.optional() });
/** Cardio types are free text. "Zone 2 Elliptical" is the pre-2.1 name for "Elliptical". */
export const cleanActivity = (name: string) => {
  const text = name.trim().replace(/\s+/g, ' ');
  return /^zone 2 elliptical$/i.test(text) ? 'Elliptical' : text;
};
export const cardioS = z.object({
  activity: z.string().max(60).transform(cleanActivity).pipe(z.string().min(1).max(40)),
  duration: num,
  heartRate: z.number().int().min(1).max(300).nullable(),
  distance: num,
  unit: z.enum(['mi', 'km']),
});
export const sessionS = z.object({
  id: idS,
  queueId: idS.nullable(),
  templateId: idS,
  name: nameS,
  kind: z.enum(['strength', 'cardio', 'rest']),
  cycle: z.number().int().positive(),
  startedAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  entries: z.array(entryS).max(100),
  cardio: cardioS,
  extraCardio: cardioS.optional(),
  afterWorkoutId: idS.optional(),
  planDayId: idS.optional(),
  notes: z.string().max(5000),
});
export const stateSchema = z.object({
  version: z.literal(1),
  library: z.array(exerciseS).min(1).max(5000),
  templates: z.array(templateS).min(1).max(100),
  defaultOrder: z.array(idS).min(1).max(100),
  planDays: z.array(planDayS).min(1).max(100).optional(),
  planId: idS.optional(),
  planName: nameS.optional(),
  otherPlans: z.array(planS).max(50).optional(),
  features: z.number().int().optional(),
  queue: z.array(queueS).max(100),
  cycle: z.number().int().positive(),
  draft: sessionS.nullable(),
  history: z.array(sessionS).max(50000),
  settings: z.object({
    restSeconds: z.number().int().min(15).max(3600),
    autoTimer: z.boolean(),
    sound: z.boolean(),
    vibration: z.boolean(),
    distanceUnit: z.enum(['mi', 'km']),
  }),
  timer: z.object({
    endsAt: z.number().finite().nullable(),
    duration: z.number().min(0).max(86400),
    pausedRemaining: z.number().min(0).max(86400).nullable(),
  }),
});
export type AppState = z.infer<typeof stateSchema>;
export type Exercise = z.infer<typeof exerciseS>;
export type Entry = z.infer<typeof entryS>;
export type WorkoutSet = z.infer<typeof setS>;
export type Template = z.infer<typeof templateS>;
export type QueueItem = z.infer<typeof queueS>;
export type Session = z.infer<typeof sessionS>;
export type PlanDay = z.infer<typeof planDayS>;
export type Plan = z.infer<typeof planS>;
export const uid = () => crypto.randomUUID();
export function errorText(e: unknown): string {
  return e instanceof z.ZodError
    ? 'Some values are missing or out of range. Check them and try again.'
    : (e as Error).message;
}
/** Marks notebooks written by a version that knows about notes, muscles and several plans. */
export const FEATURES = 1;
