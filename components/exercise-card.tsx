import { memo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  MoreHorizontal,
  Minus,
  Plus,
  Repeat2,
  SlidersHorizontal,
  StickyNote,
  Trash2,
} from 'lucide-react';
import NumberField from './number-field';
import { ActionSheet, SetCount } from './kit';
import { type Entry, type WorkoutSet, type AppState, canonicalExerciseId, lastEntry } from '@/lib/workouts';

export function Stepper({
  integer = false,
  value,
  onChange,
  step,
  min = 0,
  max = 10000,
  label,
  holdEmpty,
  required,
}: {
  holdEmpty?: boolean;
  required?: boolean;
  integer?: boolean;
  value: number | null;
  onChange: (v: number | null) => void;
  step: number;
  min?: number;
  max?: number;
  label: string;
}) {
  const by = (delta: number) => onChange(Math.max(min, Math.min(max, Math.round(((value ?? 0) + delta) * 100) / 100)));
  return (
    <div className="stepper">
      <button type="button" aria-label={`Decrease ${label} by ${step}`} onClick={() => by(-step)}>
        <Minus size={16} />
      </button>
      <NumberField
        integer={integer}
        aria-label={label}
        min={min}
        max={max}
        holdEmpty={holdEmpty}
        required={required}
        value={value}
        placeholder="–"
        onChange={onChange}
      />
      <button type="button" aria-label={`Increase ${label} by ${step}`} onClick={() => by(step)}>
        <Plus size={16} />
      </button>
    </div>
  );
}
type CardProps = {
  entry: Entry;
  index: number;
  total: number;
  state: AppState;
  onSet: (setId: string, change: Partial<WorkoutSet>) => void;
  onToggle: (set: WorkoutSet) => void;
  onSetCount: (count: number) => void;
  onMove: (delta: number) => void;
  onSwap: () => void;
  onRemove: () => void;
  onOptions: () => void;
  onNote: (exerciseId: string) => void;
  onOpen: (exerciseId: string) => void;
};
/**
 * Editing one exercise redraws only its card. The callbacks are new on every
 * render but depend only on the entry and index, which are compared here.
 */
export default memo(
  ExerciseCard,
  (a: CardProps, b: CardProps) =>
    a.entry === b.entry &&
    a.index === b.index &&
    a.total === b.total &&
    a.state.history === b.state.history &&
    a.state.library === b.state.library &&
    a.state.draft?.templateId === b.state.draft?.templateId,
);
function ExerciseCard({
  entry,
  index,
  total,
  state,
  onSet,
  onToggle,
  onSetCount,
  onMove,
  onSwap,
  onRemove,
  onOptions,
  onNote,
  onOpen,
}: CardProps) {
  const [menu, setMenu] = useState(false);
  const previous = lastEntry(state, entry.exerciseId, state.draft!.templateId),
    last = previous?.entry.sets.filter(s => s.completed);
  const exerciseId = canonicalExerciseId(state, entry.exerciseId),
    note = state.library.find(e => e.id === exerciseId)!.note;
  const sameWeight = last?.every(s => s.weight === last[0].weight);
  const hint = last
    ? `Last time ${sameWeight ? `${last[0].weight} × ${last.map(s => s.reps).join(', ')}` : last.map(s => `${s.weight} × ${s.reps}`).join(' · ')}${previous!.session.templateId !== state.draft!.templateId ? ` (${previous!.session.name})` : ''}`
    : 'First time logging this';
  return (
    <article className="card exercise" aria-label={entry.name}>
      <div className="exercise-head">
        <div className="relative min-w-0 flex-1">
          <h3 className="exercise-name">
            <button
              type="button"
              className="exercise-link"
              aria-label={`${entry.name}: history and details`}
              onClick={() => onOpen(exerciseId)}
            >
              {entry.name}
              <ChevronRight size={18} />
            </button>
          </h3>
          <p className="hint">{hint}</p>
        </div>
        <button
          type="button"
          className="icon-btn -mt-2 -mr-1"
          aria-label={`Options for ${entry.name}`}
          onClick={() => setMenu(true)}
        >
          <MoreHorizontal size={21} />
        </button>
      </div>
      {note && (
        <button
          type="button"
          className="exercise-note"
          aria-label={`Edit note for ${entry.name}: ${note}`}
          onClick={() => onNote(exerciseId)}
        >
          <StickyNote size={16} />
          <span>{note}</span>
        </button>
      )}
      <div className="set-row set-labels" aria-hidden="true">
        <span />
        <span>{entry.perHand ? 'lbs each hand' : 'lbs'}</span>
        <span>reps</span>
        <span />
      </div>
      {entry.sets.map((set, i) => (
        <div key={set.id} className={`set-row ${set.completed ? 'done' : ''}`}>
          <span className="num set-index">{i + 1}</span>
          <Stepper
            label={`${entry.name} set ${i + 1} weight`}
            value={set.weight}
            step={entry.step}
            holdEmpty={set.completed}
            onChange={weight => onSet(set.id, { weight, completed: weight === null ? false : set.completed })}
          />
          <Stepper
            label={`${entry.name} set ${i + 1} reps`}
            value={set.reps}
            integer
            holdEmpty={set.completed}
            step={1}
            min={1}
            max={1000}
            onChange={reps => onSet(set.id, { reps, completed: reps === null ? false : set.completed })}
          />
          <button
            type="button"
            role="checkbox"
            className="check"
            aria-checked={set.completed}
            aria-label={`${set.completed ? 'Undo' : 'Complete'} ${entry.name} set ${i + 1}`}
            onClick={() => onToggle(set)}
          >
            <Check size={22} strokeWidth={2.8} />
          </button>
        </div>
      ))}
      <div className="flex justify-center mt-1">
        <SetCount count={entry.sets.length} name={entry.name} onChange={onSetCount} />
      </div>
      {menu && (
        <ActionSheet
          title={entry.name}
          onClose={() => setMenu(false)}
          actions={[
            { label: 'Swap for another exercise', icon: <Repeat2 size={20} />, run: onSwap },
            {
              label: note ? 'Edit note' : 'Add a note',
              detail: 'Shows every time you do this exercise',
              icon: <StickyNote size={20} />,
              run: () => onNote(exerciseId),
            },
            {
              label: 'Weight settings',
              detail: `Buttons change by ${entry.step} lbs · ${entry.perHand ? 'weight is per hand' : 'total weight'}`,
              icon: <SlidersHorizontal size={20} />,
              run: onOptions,
            },
            { label: 'Move up', icon: <ArrowUp size={20} />, disabled: index === 0, run: () => onMove(-1) },
            { label: 'Move down', icon: <ArrowDown size={20} />, disabled: index === total - 1, run: () => onMove(1) },
            { label: 'Remove from workout', icon: <Trash2 size={20} />, danger: true, run: onRemove },
          ]}
        />
      )}
    </article>
  );
}
