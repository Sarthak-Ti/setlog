import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Dumbbell, GitMerge, MoreHorizontal, Pencil, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ProgressChart, { type Metric } from './progress-chart';
import { ActionSheet, ChoiceList, PageBar, Segmented, Sheet } from './kit';
import { dayDate, prettyDate, shortDate } from '@/lib/format';
import { describeMuscles } from '@/lib/muscles';
import { musclesOf } from '@/lib/volume';
import {
  activeExercises,
  canonicalExerciseId,
  errorText,
  exerciseHistory,
  exerciseInUse,
  exerciseSummaries,
  fuzzyMatch,
  type AppState,
  type Exercise,
  type Session,
} from '@/lib/workouts';
import type { ReactNode } from 'react';

type Props = {
  state: AppState;
  tools: ReactNode;
  /** Opened from today's workout, so going back returns there. */
  linkedId?: string;
  onReturn: () => void;
  onSession: (session: Session) => void;
  onMerge: (source: string, target: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onNote: (id: string) => void;
  onMuscles: (id: string) => void;
  onPerHand: (id: string, perHand: boolean) => void;
};
export default function ExerciseLibrary(props: Props) {
  const { state } = props,
    [query, setQuery] = useState(''),
    [selected, setSelected] = useState(props.linkedId ?? null),
    listScroll = useRef(0);
  const exercises = useMemo(() => activeExercises(state).sort((a, b) => a.name.localeCompare(b.name)), [state.library]);
  const summaries = useMemo(() => exerciseSummaries(state), [state.library, state.history]);
  const exercise = exercises.find(e => e.id === selected);
  // Details open at the top; going back returns to the same place in the list.
  useEffect(() => {
    window.scrollTo(0, exercise ? 0 : listScroll.current);
  }, [exercise?.id]);
  if (exercise)
    return (
      <ExerciseDetail
        key={exercise.id}
        {...props}
        exercise={exercise}
        exercises={exercises}
        linked={exercise.id === props.linkedId}
        onBack={() => (exercise.id === props.linkedId ? props.onReturn() : setSelected(null))}
      />
    );
  const shown = exercises.filter(e => fuzzyMatch(e.name, query)),
    logged = shown.filter(e => summaries.has(e.id)),
    unused = shown.filter(e => !summaries.has(e.id));
  const list = (items: Exercise[]) => (
    <div className="card rows">
      {items.map(e => {
        const s = summaries.get(e.id);
        return (
          <button
            type="button"
            key={e.id}
            className="exercise-row"
            onClick={() => {
              listScroll.current = window.scrollY;
              setSelected(e.id);
            }}
          >
            <span className="flex-1 min-w-0">
              <span className="block font-semibold">{e.name}</span>
              {s && (
                <span className="hint block">
                  {s.sessions} {s.sessions === 1 ? 'session' : 'sessions'} · {shortDate(s.last)}
                </span>
              )}
            </span>
            {s && s.lastWeight > 0 && <span className="row-value num">{s.lastWeight} lbs</span>}
            <ChevronRight size={17} className="text-muted-foreground shrink-0" />
          </button>
        );
      })}
    </div>
  );
  return (
    <>
      <PageBar title="Exercises" detail={`${exercises.length} saved`}>
        {props.tools}
      </PageBar>
      <div className="stack">
        <label className="search on-page">
          <Search size={18} />
          <input
            aria-label="Search saved exercises"
            placeholder="Search exercises…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </label>
        {logged.length > 0 && list(logged)}
        {unused.length > 0 && (
          <section>
            <h2 className="section-title px-1">Not logged yet</h2>
            {list(unused)}
          </section>
        )}
        {!shown.length && <p className="hint text-center p-8">No matching exercises.</p>}
      </div>
    </>
  );
}
function ExerciseDetail({
  state,
  exercise,
  exercises,
  tools,
  linked,
  onBack,
  onSession,
  onMerge,
  onRename,
  onDelete,
  onNote,
  onMuscles,
  onPerHand,
}: Props & { exercise: Exercise; exercises: Exercise[]; linked: boolean; onBack: () => void }) {
  const rows = useMemo(() => exerciseHistory(state, exercise.id), [state.library, state.history, exercise.id]),
    points = useMemo(() => [...rows].reverse(), [rows]);
  const [metric, setMetric] = useState<Metric>(() => (rows.length && rows.every(r => !r.weight) ? 'reps' : 'weight')),
    [panel, setPanel] = useState<'menu' | 'merge' | 'rename' | null>(null),
    [name, setName] = useState(exercise.name),
    [error, setError] = useState('');
  const inUse = exerciseInUse(state, exercise.id),
    merged = state.library.filter(e => e.mergedInto && canonicalExerciseId(state, e.id) === exercise.id);
  return (
    <>
      <header className="bar">
        <button
          type="button"
          className="icon-btn -ml-2"
          aria-label={linked ? 'Back to workout' : 'All exercises'}
          onClick={onBack}
        >
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="!text-xl truncate">{exercise.name}</h1>
          <p className="hint truncate">
            {rows.length} {rows.length === 1 ? 'session' : 'sessions'}
            {exercise.perHand ? ' · weight per hand' : ''}
          </p>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={`Manage ${exercise.name}`}
          onClick={() => setPanel('menu')}
        >
          <MoreHorizontal size={21} />
        </button>
        {tools}
      </header>
      <div className="stack">
        <section className="card rows">
          <button type="button" onClick={() => onNote(exercise.id)}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Note</span>
              <span className="hint block whitespace-pre-wrap">
                {exercise.note ?? 'Add a reminder that shows every time you do this'}
              </span>
            </span>
            <ChevronRight size={17} className="text-muted-foreground shrink-0" />
          </button>
          <button type="button" onClick={() => onMuscles(exercise.id)}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Muscles worked</span>
              <span className="hint block">
                {describeMuscles(musclesOf(exercise)) || 'Choose, so its sets are counted'}
              </span>
            </span>
            <ChevronRight size={17} className="text-muted-foreground shrink-0" />
          </button>
          <div>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Weight is</span>
              <span className="hint block">Past sessions too</span>
            </span>
            <div className="w-[168px] shrink-0">
              <Segmented<'total' | 'hand'>
                label="Weight is"
                value={exercise.perHand ? 'hand' : 'total'}
                onChange={to => onPerHand(exercise.id, to === 'hand')}
                options={[
                  { id: 'total', name: 'Total' },
                  { id: 'hand', name: 'Per hand' },
                ]}
              />
            </div>
          </div>
        </section>
        {points.length ? (
          <section className="card card-pad">
            <Segmented
              label="Chart measure"
              value={metric}
              onChange={setMetric}
              options={[
                { id: 'weight', name: 'Heaviest' },
                { id: 'volume', name: 'Volume' },
                { id: 'reps', name: 'Reps' },
              ]}
            />
            <ProgressChart points={points} metric={metric} name={exercise.name} onSession={onSession} />
            <p className="hint text-center mt-3">
              {metric === 'volume'
                ? 'Volume is weight × reps. Per-hand weights aren’t doubled.'
                : 'Tap or drag on the chart to see each session.'}
            </p>
          </section>
        ) : (
          <section className="card empty">
            <Dumbbell className="text-primary" size={32} />
            <h2>No sets logged yet</h2>
            <p>Your chart will appear after you complete this exercise.</p>
          </section>
        )}
        {rows.length > 0 && (
          <section>
            <h2 className="section-title px-1">All sessions</h2>
            <div className="card rows">
              {rows.map(row => (
                <button
                  type="button"
                  className="history-row"
                  key={row.session.id}
                  onClick={() => onSession(row.session)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {dayDate(row.session.completedAt!)}{' '}
                      <span className="font-normal text-muted-foreground">· {row.session.name}</span>
                    </span>
                    <span className="hint num block">{row.sets.map(s => `${s.weight} × ${s.reps}`).join(' · ')}</span>
                    {row.entries.some(e => e.perHand !== exercise.perHand) && (
                      <span className="hint block">
                        Logged {row.entries[0].perHand ? 'per hand' : 'as total weight'} that day.
                      </span>
                    )}
                  </span>
                  <ChevronRight size={17} className="text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}
        {merged.length > 0 && (
          <p className="hint px-1">Includes merged entries: {merged.map(e => e.name).join(', ')}.</p>
        )}
      </div>
      {panel === 'menu' && (
        <ActionSheet
          title={exercise.name}
          description={rows.length ? `Last logged ${prettyDate(rows[0].session.completedAt!)}` : undefined}
          onClose={() => setPanel(null)}
          actions={[
            {
              label: 'Rename',
              icon: <Pencil size={20} />,
              run: () => {
                setName(exercise.name);
                setError('');
                setPanel('rename');
              },
            },
            {
              label: 'Merge a duplicate',
              detail: 'Combine its history with another exercise',
              icon: <GitMerge size={20} />,
              run: () => setPanel('merge'),
            },
            {
              label: 'Delete',
              detail: inUse ? `Can’t delete: ${inUse[0].toLowerCase() + inUse.slice(1)}` : undefined,
              icon: <Trash2 size={20} />,
              danger: true,
              disabled: !!inUse,
              run: () => onDelete(exercise.id),
            },
          ]}
        />
      )}
      {panel === 'rename' && (
        <Sheet
          title="Rename exercise"
          description="Also updates the name in your logged workouts."
          onClose={() => setPanel(null)}
        >
          <form
            className="grid gap-3"
            onSubmit={e => {
              e.preventDefault();
              try {
                onRename(exercise.id, name);
                setPanel(null);
              } catch (e) {
                setError(errorText(e));
              }
            }}
          >
            <input
              data-autofocus
              className="field"
              aria-label="Exercise name"
              maxLength={100}
              autoComplete="off"
              value={name}
              onChange={e => {
                setName(e.target.value);
                setError('');
              }}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={!name.trim() || name.trim() === exercise.name}>
              Save name
            </Button>
          </form>
        </Sheet>
      )}
      {panel === 'merge' && (
        <Sheet
          title={`Merge ${exercise.name} into…`}
          description="Pick the exercise to keep. Only ones that log weight the same way are listed."
          onClose={() => setPanel(null)}
        >
          <ChoiceList
            placeholder="Search exercises…"
            items={exercises
              .filter(e => e.id !== exercise.id && e.perHand === exercise.perHand)
              .map(e => ({ id: e.id, name: e.name }))}
            onPick={id => {
              setPanel(null);
              onMerge(exercise.id, id);
            }}
          />
        </Sheet>
      )}
    </>
  );
}
