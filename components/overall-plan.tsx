import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  History,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Stepper } from './exercise-card';
import MuscleVolume from './muscle-volume';
import NewWorkout from './new-workout';
import { ActionSheet, ChoiceList, KindTile, SelectField, Sheet } from './kit';
import {
  activeExercises,
  errorText,
  move,
  uid,
  type AppState,
  type Plan,
  type PlanDay,
  type Session,
} from '@/lib/workouts';

type Panel =
  | { type: 'exercise'; dayId: string; at: number }
  | { type: 'day'; dayId: string }
  | { type: 'addExercise'; dayId: string }
  | { type: 'addDay' }
  | { type: 'volume' }
  | { type: 'newWorkout'; name: string };
export default function OverallPlan({
  state,
  plan,
  isNew,
  active: inUse,
  onClose,
  onSave,
  onRestart,
  onSession,
  onDiscard,
  onCreateWorkout,
  onCreateExercise,
  onMuscles,
}: {
  state: AppState;
  plan: Plan;
  isNew: boolean;
  /** This plan fills the queue. */ active: boolean;
  onCreateWorkout: (name: string, exerciseIds: string[]) => string | null;
  onCreateExercise: (name: string) => string | null;
  onMuscles: (id: string) => void;
  onDiscard: (run: () => void) => void;
  onClose: () => void;
  onSave: (days: PlanDay[], original: PlanDay[]) => Promise<void>;
  onRestart: (days: PlanDay[], original: PlanDay[], id: string) => void;
  onSession: (session: Session) => void;
}) {
  const [original] = useState(() => structuredClone(plan.days)),
    [days, setDays] = useState(() => structuredClone(plan.days)),
    [open, setOpen] = useState<string | null>(null),
    [panel, setPanel] = useState<Panel | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const changed = JSON.stringify(days) !== JSON.stringify(original),
    dirty = changed || isNew,
    close = () => {
      if (busy) return;
      if (changed) onDiscard(onClose);
      else onClose();
    };
  const update = (id: string, patch: Partial<PlanDay>) =>
    setDays(all => all.map(d => (d.id === id ? { ...d, ...patch } : d)));
  const template = (id: string) => state.templates.find(t => t.id === id)!,
    nameOf = (id: string) => state.library.find(e => e.id === id)!.name;
  const addDay = (day: PlanDay) => {
    setDays([...days, day]);
    setOpen(day.id);
    setPanel(null);
  };
  const workouts = state.templates.map(t => ({ id: t.id, name: t.name, detail: t.focus, kind: t.kind }));
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (dirty) await onSave(days, original);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const active = panel && 'dayId' in panel ? days.find(d => d.id === panel.dayId) : undefined,
    dayAt = active ? days.indexOf(active) : -1;
  const previous =
    active &&
    (state.history.find(s => s.planDayId === active.id && s.templateId === active.templateId) ??
      state.history.find(s => s.templateId === active.templateId && !s.afterWorkoutId));
  return (
    <Sheet
      tall
      title={plan.name}
      description={
        inUse
          ? 'Repeats from Day 1. Changes apply the next time each day comes up.'
          : isNew
            ? 'Add your days in order. The plan repeats from Day 1.'
            : 'Repeats from Day 1. Your queue won’t change until you switch to it.'
      }
      onClose={close}
      footer={
        <Button disabled={busy || !days.length} className="flex-1" onClick={save}>
          {busy ? 'Saving…' : isNew ? 'Save new plan' : dirty ? 'Save plan' : 'Done'}
        </Button>
      }
    >
      <div className="grid gap-2">
        {days.map((day, index) => {
          const routine = template(day.templateId),
            expanded = open === day.id;
          return (
            <section key={day.id} className="rounded-2xl bg-[var(--field)]">
              <div className="flex items-center">
                <button
                  type="button"
                  className="flex items-center gap-3 flex-1 min-w-0 text-left p-3"
                  aria-expanded={expanded}
                  aria-label={`Day ${index + 1}: ${routine.name}`}
                  onClick={() => setOpen(expanded ? null : day.id)}
                >
                  <KindTile kind={routine.kind} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold truncate">{routine.name}</span>
                    <span className="hint block truncate">
                      Day {index + 1}
                      {routine.kind === 'strength' ? ` · ${day.exercises.length} exercises` : ''}
                    </span>
                  </span>
                  <ChevronDown
                    size={18}
                    className={`text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  className="icon-btn mr-1"
                  aria-label={`Options for day ${index + 1}`}
                  onClick={() => setPanel({ type: 'day', dayId: day.id })}
                >
                  <MoreHorizontal size={20} />
                </button>
              </div>
              {expanded && (
                <div className="px-3 pb-3 grid gap-3">
                  <SelectField
                    className="!bg-popover"
                    label={`Workout for day ${index + 1}`}
                    value={day.templateId}
                    items={workouts}
                    onChange={id =>
                      update(day.id, { templateId: id, exercises: structuredClone(template(id).exercises) })
                    }
                  />
                  {routine.kind === 'strength' && (
                    <>
                      {day.exercises.map((exercise, at) => (
                        <div className="flex items-center gap-2" key={`${exercise.exerciseId}-${at}`}>
                          <div className="min-w-0 flex-1 pl-1">
                            <p className="text-[15px] font-medium leading-snug">{nameOf(exercise.exerciseId)}</p>
                            <p className="hint">{exercise.optional ? 'optional · sets' : 'sets'}</p>
                          </div>
                          <div className="w-[126px] shrink-0 [&_.stepper]:bg-popover">
                            <Stepper
                              integer
                              required
                              step={1}
                              min={1}
                              max={100}
                              label={`Plan sets for ${nameOf(exercise.exerciseId)}`}
                              value={exercise.sets}
                              onChange={sets => {
                                if (sets)
                                  update(day.id, {
                                    exercises: day.exercises.map((x, i) => (i === at ? { ...x, sets } : x)),
                                  });
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            className="icon-btn !w-9"
                            aria-label={`Options for ${nameOf(exercise.exerciseId)}`}
                            onClick={() => setPanel({ type: 'exercise', dayId: day.id, at })}
                          >
                            <MoreHorizontal size={19} />
                          </button>
                        </div>
                      ))}
                      <Button
                        variant="outline"
                        size="sm"
                        className="!bg-popover"
                        onClick={() => setPanel({ type: 'addExercise', dayId: day.id })}
                      >
                        <Plus size={17} />
                        Add exercise
                      </Button>
                    </>
                  )}
                </div>
              )}
            </section>
          );
        })}
        <Button variant="outline" disabled={days.length >= 100} onClick={() => setPanel({ type: 'addDay' })}>
          <Plus size={18} />
          Add day
        </Button>
        {!days.length && <p className="hint text-center py-4">Start with your first training day.</p>}
        {days.length > 0 && (
          <button
            type="button"
            className="flex items-center gap-3 p-3 text-left w-full"
            onClick={() => setPanel({ type: 'volume' })}
          >
            <span className="tile">
              <ChartNoAxesColumn size={19} />
            </span>
            <span className="flex-1 font-semibold">Weekly sets by muscle</span>
            <ChevronRight size={17} className="text-muted-foreground" />
          </button>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {panel?.type === 'day' && active && (
        <ActionSheet
          title={`Day ${dayAt + 1} · ${template(active.templateId).name}`}
          onClose={() => setPanel(null)}
          actions={[
            {
              label: inUse ? `Restart queue from day ${dayAt + 1}` : `Switch to this plan at day ${dayAt + 1}`,
              disabled: isNew,
              ...(isNew ? { detail: 'Save the plan first' } : {}),
              icon: <RotateCcw size={20} />,
              run: () => onRestart(days, original, active.id),
            },
            {
              label: 'See previous session',
              icon: <History size={20} />,
              disabled: !previous,
              run: () => onSession(previous!),
            },
            {
              label: 'Move earlier',
              icon: <ArrowUp size={20} />,
              disabled: dayAt === 0,
              run: () => setDays(move(days, dayAt, dayAt - 1)),
            },
            {
              label: 'Move later',
              icon: <ArrowDown size={20} />,
              disabled: dayAt === days.length - 1,
              run: () => setDays(move(days, dayAt, dayAt + 1)),
            },
            {
              label: 'Remove day',
              icon: <Trash2 size={20} />,
              danger: true,
              disabled: days.length === 1,
              run: () => setDays(days.filter(d => d.id !== active.id)),
            },
          ]}
        />
      )}
      {panel?.type === 'exercise' && active?.exercises[panel.at] && (
        <ActionSheet
          title={nameOf(active.exercises[panel.at].exerciseId)}
          onClose={() => setPanel(null)}
          actions={[
            {
              label: active.exercises[panel.at].optional ? 'Make it a regular exercise' : 'Make it optional',
              detail: 'Optional exercises are offered, not added automatically',
              icon: <Plus size={20} />,
              run: () =>
                update(active.id, {
                  exercises: active.exercises.map((x, i) => (i === panel.at ? { ...x, optional: !x.optional } : x)),
                }),
            },
            {
              label: 'Move up',
              icon: <ArrowUp size={20} />,
              disabled: panel.at === 0,
              run: () => update(active.id, { exercises: move(active.exercises, panel.at, panel.at - 1) }),
            },
            {
              label: 'Move down',
              icon: <ArrowDown size={20} />,
              disabled: panel.at === active.exercises.length - 1,
              run: () => update(active.id, { exercises: move(active.exercises, panel.at, panel.at + 1) }),
            },
            {
              label: 'Remove from day',
              icon: <Trash2 size={20} />,
              danger: true,
              run: () => update(active.id, { exercises: active.exercises.filter((_, i) => i !== panel.at) }),
            },
          ]}
        />
      )}
      {panel?.type === 'addExercise' && active && (
        <Sheet
          title="Add exercise"
          description={`To day ${dayAt + 1}, ${template(active.templateId).name}`}
          onClose={() => setPanel(null)}
        >
          <ChoiceList
            placeholder="Search exercises…"
            items={activeExercises(state)
              .filter(e => !active.exercises.some(x => x.exerciseId === e.id))
              .map(e => ({ id: e.id, name: e.name }))}
            create={{
              label: n => `Create “${n}”`,
              detail: 'Saved for future workouts too',
              run: n => {
                const id = onCreateExercise(n);
                if (id && !active.exercises.some(x => x.exerciseId === id))
                  update(active.id, { exercises: [...active.exercises, { exerciseId: id, sets: 3, optional: false }] });
                setPanel(null);
              },
            }}
            onPick={id => {
              update(active.id, { exercises: [...active.exercises, { exerciseId: id, sets: 3, optional: false }] });
              setPanel(null);
            }}
          />
        </Sheet>
      )}
      {panel?.type === 'addDay' && (
        <Sheet title="Add a day" description={`Becomes day ${days.length + 1}`} onClose={() => setPanel(null)}>
          <ChoiceList
            search
            placeholder="Search, or name a new workout…"
            items={workouts}
            create={{
              label: n => `Create “${n}”`,
              detail: 'Choose its exercises next',
              run: name => setPanel({ type: 'newWorkout', name }),
            }}
            onPick={id => {
              addDay({ id: uid(), templateId: id, exercises: structuredClone(template(id).exercises) });
            }}
          />
          <p className="hint mt-4">To make a new workout, type its name.</p>
        </Sheet>
      )}
      {panel?.type === 'newWorkout' && (
        <NewWorkout
          state={state}
          name={panel.name}
          action="Add"
          description={`Becomes day ${days.length + 1}. Pick exercises in the order you’ll do them.`}
          onBack={() => setPanel({ type: 'addDay' })}
          onClose={() => setPanel(null)}
          onCreateExercise={onCreateExercise}
          onSave={(name, ids) => {
            const id = onCreateWorkout(name, ids);
            if (id)
              addDay({
                id: uid(),
                templateId: id,
                exercises: ids.map(exerciseId => ({ exerciseId, sets: 3, optional: false })),
              });
          }}
        />
      )}
      {panel?.type === 'volume' && (
        <MuscleVolume
          state={state}
          plan={{ name: plan.name, days }}
          onClose={() => setPanel(null)}
          onMuscles={onMuscles}
        />
      )}
    </Sheet>
  );
}
