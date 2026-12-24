import { useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import {
  Activity,
  CheckCheck,
  History,
  ListOrdered,
  Moon,
  MoreHorizontal,
  Play,
  Plus,
  RotateCcw,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import CardioFields from './cardio-fields';
import ExerciseCard from './exercise-card';
import WorkoutPreview from './workout-preview';
import { Elapsed } from './clock';
import { ActionSheet, KindIcon, KindTile } from './kit';
import type { WorkoutActions } from '@/hooks/use-workout-actions';
import {
  blankCardio,
  canonicalExerciseId,
  makeEntry,
  move,
  queuePlanDay,
  setCount,
  type AppState,
  type Entry,
  type Session,
} from '@/lib/workouts';

type Props = {
  state: AppState;
  draft: Session | null;
  saveStatus: string;
  /** How far down to start when coming back from an exercise. */
  returnTo: RefObject<number>;
  onView: (queueId: string | null) => void;
  actions: WorkoutActions;
  onAddExercise: () => void;
  onWeight: (entry: Entry) => void;
  onSession: (session: Session) => void;
  onRestart: () => void;
  onAddWorkout: () => void;
  onNote: (exerciseId: string) => void;
  /** Open an exercise's own page. */
  onExercise: (exerciseId: string) => void;
};
export default function TodayView(p: Props) {
  const { state, draft, actions } = p,
    [menu, setMenu] = useState(false);
  useLayoutEffect(() => {
    if (!p.returnTo.current) return;
    window.scrollTo(0, p.returnTo.current);
    p.returnTo.current = 0;
  }, []);
  const template = state.templates.find(t => t.id === draft?.templateId);
  if (!draft || !template)
    return (
      <section className="card empty">
        <ListOrdered className="text-primary" size={34} />
        <h2>Nothing in your queue</h2>
        <p>Restart your plan, or add a saved workout.</p>
        <div className="flex flex-wrap justify-center gap-3 mt-6">
          <Button onClick={p.onRestart}>
            <RotateCcw size={18} />
            Restart queue
          </Button>
          <Button variant="outline" onClick={p.onAddWorkout}>
            <Plus size={18} />
            Add workout
          </Button>
        </div>
      </section>
    );
  const preview = draft.queueId !== state.draft?.queueId,
    strength = draft.kind === 'strength';
  const done = setCount(draft),
    total = draft.entries.reduce((n, e) => n + e.sets.length, 0);
  const previous = state.history.find(s => s.kind !== 'rest' && !s.afterWorkoutId);
  const planned =
    queuePlanDay(
      state,
      state.queue.find(q => q.id === draft.queueId)!,
    )?.exercises ?? template.exercises;
  const optional = preview
    ? []
    : planned.filter(
        e => e.optional && !draft.entries.some(a => canonicalExerciseId(state, a.exerciseId) === e.exerciseId),
      );
  const facts: ReactNode[] = [
    `Cycle ${draft.cycle}`,
    ...(strength ? [`${done} of ${total} sets`] : []),
    ...(draft.startedAt && draft.kind !== 'rest' ? [<Elapsed key="t" since={draft.startedAt} />] : []),
  ];
  return (
    <div className="stack">
      <div className="chips" role="group" aria-label="View a workout">
        {state.queue.map((q, i) => {
          const t = state.templates.find(t => t.id === q.templateId)!;
          return (
            <button
              type="button"
              key={q.id}
              className="chip"
              data-kind={t.kind}
              aria-pressed={q.id === draft.queueId}
              aria-label={`${t.name}, ${i === 0 ? 'current workout' : `${i} after this`}`}
              onClick={() => p.onView(i === 0 ? null : q.id)}
            >
              <KindIcon kind={t.kind} size={16} />
              <span className="truncate">{t.name}</span>
            </button>
          );
        })}
      </div>
      <section className="workout-title">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2>{draft.name}</h2>
            <p className="text-muted-foreground mt-1">{template.focus}</p>
          </div>
          {!preview && !draft.startedAt && draft.kind !== 'rest' && (
            <Button size="sm" className="rounded-full" onClick={() => actions.update(d => d)}>
              <Play size={15} />
              Start
            </Button>
          )}
          {!preview && (
            <button
              type="button"
              className="icon-btn is-filled !w-10 !h-10"
              aria-label="Workout options"
              onClick={() => setMenu(true)}
            >
              <MoreHorizontal size={20} />
            </button>
          )}
        </div>
        <p className="hint num mt-3 flex flex-wrap gap-x-2">
          {facts.map((f, i) => (
            <span key={i}>
              {i > 0 && (
                <span className="mr-2" aria-hidden="true">
                  ·
                </span>
              )}
              {f}
            </span>
          ))}
        </p>
        {strength && !preview && (
          <div
            className="progress mt-2"
            role="progressbar"
            aria-label="Completed sets"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
          >
            <span style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
        )}
      </section>
      {preview ? (
        <>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => actions.choose(draft.queueId!)}>
              Do this today
            </Button>
            <Button variant="outline" className="flex-1" onClick={() => p.onView(null)}>
              Back to current
            </Button>
          </div>
          <WorkoutPreview session={draft} state={state} />
        </>
      ) : (
        <>
          {strength && (
            <>
              {draft.entries.map((entry, index) => (
                <ExerciseCard
                  key={entry.id}
                  entry={entry}
                  index={index}
                  total={draft.entries.length}
                  state={state}
                  onSet={(id, change) => actions.changeSet(entry, id, change)}
                  onToggle={set => actions.toggleSet(entry, set)}
                  onSetCount={count => actions.changeSetCount(entry, count)}
                  onMove={delta => actions.update(d => ({ ...d, entries: move(d.entries, index, index + delta) }))}
                  onSwap={() => actions.swapEntry(entry)}
                  onRemove={() => actions.removeEntry(entry)}
                  onOptions={() => p.onWeight(entry)}
                  onNote={p.onNote}
                  onOpen={p.onExercise}
                />
              ))}
              <div className="grid gap-2">
                <Button variant="outline" onClick={p.onAddExercise}>
                  <Plus size={18} />
                  Add exercise
                </Button>
                {optional.length > 0 && (
                  <div className="chips wrap">
                    {optional.map(e => (
                      <button
                        type="button"
                        className="chip"
                        key={e.exerciseId}
                        onClick={() =>
                          actions.update((d, s) => ({
                            ...d,
                            entries: [...d.entries, makeEntry(s, e.exerciseId, d.templateId, e.sets)],
                          }))
                        }
                      >
                        <Plus size={16} />
                        <span className="truncate">
                          {state.library.find(x => x.id === e.exerciseId)!.name} (optional)
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {draft.extraCardio ? (
                <section className="card card-pad">
                  <div className="flex items-center gap-3 mb-4">
                    <KindTile kind="cardio" />
                    <h3 className="font-semibold flex-1">Extra cardio</h3>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => actions.update(({ extraCardio, ...rest }) => rest)}
                    >
                      Remove
                    </Button>
                  </div>
                  <CardioFields
                    state={state}
                    value={draft.extraCardio}
                    onChange={extraCardio => actions.update(d => ({ ...d, extraCardio }))}
                  />
                </section>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => actions.update((d, s) => ({ ...d, extraCardio: blankCardio(s) }))}
                >
                  <Activity size={18} />
                  Add cardio
                </Button>
              )}
            </>
          )}
          {draft.kind === 'cardio' && (
            <section className="card card-pad">
              <CardioFields
                key={draft.id}
                state={state}
                value={draft.cardio}
                onChange={cardio => actions.update(d => ({ ...d, cardio }))}
              />
            </section>
          )}
          {draft.kind === 'rest' && (
            <section className="card flex items-center gap-4 card-pad">
              <KindTile kind="rest" />
              <p className="text-muted-foreground">
                Nothing to log. Mark it complete when you’re ready for the next workout.
              </p>
            </section>
          )}
          <label className="block">
            <span className="label">Notes</span>
            <textarea
              rows={2}
              maxLength={5000}
              className="field on-page"
              placeholder="Anything to remember next time…"
              value={draft.notes}
              onChange={e => {
                const notes = e.target.value;
                actions.update(d => ({ ...d, notes }));
              }}
            />
          </label>
          <Button className="h-14 text-base" onClick={actions.finish}>
            <CheckCheck size={20} />
            {draft.kind === 'rest' ? 'Complete rest day' : 'Finish workout'}
          </Button>
          <p className="hint text-center">{p.saveStatus}</p>
        </>
      )}
      {menu && (
        <ActionSheet
          title={draft.name}
          onClose={() => setMenu(false)}
          actions={[
            {
              label: 'Open last workout',
              detail: previous?.name,
              icon: <History size={20} />,
              disabled: !previous,
              run: () => p.onSession(previous!),
            },
            ...(strength
              ? [
                  {
                    label: 'Save as my routine',
                    detail: 'Use these exercises and set counts next time',
                    icon: <Save size={20} />,
                    run: actions.saveRoutine,
                  },
                ]
              : []),
            {
              label: 'Take an extra rest day',
              detail: 'Your queue stays where it is',
              icon: <Moon size={20} />,
              run: actions.extraRest,
            },
            {
              label: 'Reset this workout',
              detail: 'Clear today’s entries and start over',
              icon: <RotateCcw size={20} />,
              danger: true,
              run: actions.reset,
            },
          ]}
        />
      )}
    </div>
  );
}
