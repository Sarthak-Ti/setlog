import { useState } from 'react';
import { Activity, Check, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CardioFields from './cardio-fields';
import NumberField from './number-field';
import { ChoiceList, Sheet } from './kit';
import { prettyDate } from '@/lib/format';
import {
  activeExercises,
  blankCardio,
  canonicalExerciseId,
  errorText,
  makeEntry,
  resizeSets,
  setCount,
  volume,
  type AppState,
  type Session,
  type Entry,
  type WorkoutSet,
} from '@/lib/workouts';

const dayOf = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Change the calendar day and keep the time, capped at now for today. */
const onDay = (iso: string, day: string) => {
  const [y, m, d] = day.split('-').map(Number),
    next = new Date(iso);
  next.setFullYear(y, m - 1, d);
  return new Date(
    Math.min(next.getTime(), day === dayOf(new Date().toISOString()) ? Date.now() : Infinity),
  ).toISOString();
};
export default function SessionEditor({
  session,
  state,
  onClose,
  onSave,
  onDelete,
  onDiscard,
}: {
  onDelete: (session: Session) => void;
  onDiscard: (run: () => void) => void;
  session: Session;
  state: AppState;
  onClose: () => void;
  onSave: (
    original: Session,
    edited: Session,
    extra: Session['cardio'] | null | undefined,
    originalExtra: Session | undefined,
  ) => Promise<void>;
}) {
  const [original] = useState(session),
    [edited, setEdited] = useState(() => structuredClone(session));
  const [originalExtra] = useState(() =>
    state.history.find(s => s.kind === 'cardio' && s.afterWorkoutId === session.id),
  );
  const [extra, setExtra] = useState<Session['cardio'] | null>(originalExtra?.cardio ?? null),
    [adding, setAdding] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const dirty = JSON.stringify([edited, extra]) !== JSON.stringify([original, originalExtra?.cardio ?? null]),
    close = () => {
      if (busy) return;
      if (dirty) onDiscard(onClose);
      else onClose();
    };
  const entry = (id: string, fn: (entry: Entry) => Entry) =>
    setEdited(s => ({ ...s, entries: s.entries.map(e => (e.id === id ? fn(e) : e)) }));
  const set = (entryId: string, setId: string, patch: Partial<WorkoutSet>) =>
    entry(entryId, e => ({ ...e, sets: e.sets.map(s => (s.id === setId ? { ...s, ...patch } : s)) }));
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onSave(original, edited, edited.kind === 'strength' ? extra : undefined, originalExtra);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      tall
      title={original.name}
      description={`${prettyDate(original.completedAt!)}${edited.kind === 'strength' ? ` · ${setCount(edited)} ${setCount(edited) === 1 ? 'set' : 'sets'} · ${volume(edited).toLocaleString()} lbs` : ''}`}
      onClose={close}
      footer={
        <div className="grid gap-2 w-full">
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          <Button disabled={busy || !dirty} onClick={save}>
            {busy ? 'Saving…' : dirty ? 'Save changes' : 'No changes yet'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-6">
        {edited.kind === 'strength' && (
          <div>
            {edited.entries.map(e => (
              <section className="entry" key={e.id} aria-label={e.name}>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="exercise-name">{e.name}</h3>
                    <p className="hint">{e.perHand ? 'lbs each hand × reps' : 'lbs × reps'}</p>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Remove ${e.name} from saved workout`}
                    onClick={() => setEdited(s => ({ ...s, entries: s.entries.filter(x => x.id !== e.id) }))}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
                {e.sets.map((s, i) => (
                  <div key={s.id} className="edit-row">
                    <span className="num set-index">{i + 1}</span>
                    <NumberField
                      className="field"
                      aria-label={`${e.name} saved set ${i + 1} weight`}
                      value={s.weight}
                      onChange={weight => set(e.id, s.id, { weight })}
                    />
                    <NumberField
                      className="field"
                      integer
                      min={1}
                      max={1000}
                      aria-label={`${e.name} saved set ${i + 1} reps`}
                      value={s.reps}
                      onChange={reps => set(e.id, s.id, { reps })}
                    />
                    <button
                      type="button"
                      role="checkbox"
                      className="check !w-12"
                      aria-checked={s.completed}
                      aria-label={`${e.name} saved set ${i + 1} completed`}
                      onClick={() => set(e.id, s.id, { completed: !s.completed })}
                    >
                      <Check size={20} strokeWidth={2.8} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove ${e.name} saved set ${i + 1}`}
                      disabled={e.sets.length === 1}
                      onClick={() => entry(e.id, x => ({ ...x, sets: x.sets.filter(v => v.id !== s.id) }))}
                    >
                      <X size={17} />
                    </button>
                  </div>
                ))}
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-1"
                  disabled={e.sets.length >= 100}
                  onClick={() => entry(e.id, x => resizeSets(x, x.sets.length + 1))}
                >
                  <Plus size={16} />
                  Add set
                </Button>
              </section>
            ))}
            <Button variant="outline" className="w-full mt-4" onClick={() => setAdding(true)}>
              <Plus size={18} />
              Add exercise
            </Button>
          </div>
        )}
        {edited.kind === 'strength' &&
          (extra ? (
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="exercise-name">Cardio after this workout</h3>
                <Button variant="ghost" size="sm" onClick={() => setExtra(null)}>
                  Remove
                </Button>
              </div>
              <CardioFields state={state} value={extra} onChange={setExtra} />
            </section>
          ) : (
            <Button variant="outline" onClick={() => setExtra(blankCardio(state))}>
              <Activity size={18} />
              Add cardio
            </Button>
          ))}
        {edited.kind === 'cardio' && (
          <CardioFields state={state} value={edited.cardio} onChange={cardio => setEdited(s => ({ ...s, cardio }))} />
        )}
        {edited.kind === 'rest' && (
          <p className="text-muted-foreground">
            {edited.queueId ? 'A rest day from your plan.' : 'An extra rest day.'}
          </p>
        )}
        <label className="block">
          <span className="label">Date</span>
          <input
            className="field"
            type="date"
            aria-label="Workout date"
            max={dayOf(new Date().toISOString())}
            value={dayOf(edited.completedAt!)}
            onChange={e => {
              const day = e.target.value;
              if (/^[12]\d{3}-/.test(day))
                setEdited(s => ({
                  ...s,
                  completedAt:
                    day === dayOf(original.completedAt!) ? original.completedAt : onDay(original.completedAt!, day),
                }));
            }}
          />
        </label>
        <label className="block">
          <span className="label">Notes</span>
          <textarea
            className="field"
            rows={3}
            maxLength={5000}
            aria-label="Saved session notes"
            value={edited.notes}
            onChange={e => {
              const notes = e.target.value;
              setEdited(s => ({ ...s, notes }));
            }}
          />
        </label>
        <Button variant="ghost" className="text-destructive" disabled={busy} onClick={() => onDelete(original)}>
          <Trash2 size={18} />
          Delete this {original.kind === 'rest' ? 'rest day' : 'workout'}
        </Button>
      </div>
      {adding && (
        <Sheet title="Add exercise" onClose={() => setAdding(false)}>
          <ChoiceList
            placeholder="Search exercises…"
            items={activeExercises(state)
              .filter(e => !edited.entries.some(x => canonicalExerciseId(state, x.exerciseId) === e.id))
              .map(e => ({ id: e.id, name: e.name }))}
            onPick={id => {
              setEdited(s => ({ ...s, entries: [...s.entries, makeEntry(state, id, s.templateId)] }));
              setAdding(false);
            }}
          />
        </Sheet>
      )}
    </Sheet>
  );
}
