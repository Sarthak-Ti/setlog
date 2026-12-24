import { useState } from 'react';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet } from './kit';
import { activeExercises, fuzzyMatch, type AppState } from '@/lib/workouts';

/** Name a workout and tick its exercises in order. Missing exercises can be added on the spot. */
export default function NewWorkout({
  state,
  name: start,
  action,
  description,
  onBack,
  onClose,
  onSave,
  onCreateExercise,
}: {
  state: AppState;
  name: string;
  action: string;
  description: string;
  onBack: () => void;
  onClose: () => void;
  onSave: (name: string, exerciseIds: string[]) => void;
  onCreateExercise: (name: string) => string | null;
}) {
  const [name, setName] = useState(start),
    [query, setQuery] = useState(''),
    [selected, setSelected] = useState<string[]>([]);
  const all = activeExercises(state),
    clean = query.trim().replace(/\s+/g, ' ').slice(0, 100),
    shown = all.filter(e => fuzzyMatch(e.name, query)),
    fresh = !!clean && !state.library.some(e => e.name.toLowerCase() === clean.toLowerCase());
  const toggle = (id: string) => setSelected(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));
  const create = () => {
    const id = onCreateExercise(clean);
    if (id) {
      setSelected(ids => (ids.includes(id) ? ids : [...ids, id]));
      setQuery('');
    }
  };
  return (
    <Sheet
      tall
      title="New workout"
      description={description}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft size={18} />
            Back
          </Button>
          <Button className="flex-1" disabled={!selected.length || !name.trim()} onClick={() => onSave(name, selected)}>
            {selected.length
              ? `${action} with ${selected.length} ${selected.length === 1 ? 'exercise' : 'exercises'}`
              : `${action} workout`}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <label>
          <span className="label">Name</span>
          <input
            className="field"
            aria-label="New workout name"
            maxLength={100}
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </label>
        <input
          className="field"
          aria-label="Filter exercise checklist"
          placeholder="Search, or name a new exercise…"
          maxLength={100}
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        <div className="choices">
          {shown.map(e => {
            const at = selected.indexOf(e.id);
            return (
              <button
                type="button"
                role="checkbox"
                aria-checked={at >= 0}
                aria-label={`Include ${e.name}`}
                key={e.id}
                className="choice"
                disabled={at < 0 && selected.length >= 100}
                onClick={() => toggle(e.id)}
              >
                <span className="flex-1">{e.name}</span>
                {at >= 0 ? (
                  <span className="num grid place-items-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm">
                    {at + 1}
                  </span>
                ) : (
                  <Check size={18} className="opacity-20 mr-1" />
                )}
              </button>
            );
          })}
          {fresh && (
            <button type="button" className="choice" onClick={create}>
              <span className="tile">
                <Plus size={19} />
              </span>
              <span className="flex-1">Create “{clean}”</span>
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
