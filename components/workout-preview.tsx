import { KindTile } from './kit';
import { type AppState, type Session, canonicalExerciseId, lastEntry } from '@/lib/workouts';

const list = (sets: { weight: number | null; reps: number | null }[]) => {
  const same = sets.every(s => s.weight === sets[0].weight);
  return same
    ? `${sets[0].weight ?? '–'} lbs × ${sets.map(s => s.reps ?? '–').join(', ')}`
    : sets.map(s => `${s.weight ?? '–'} × ${s.reps ?? '–'}`).join(' · ');
};
export default function WorkoutPreview({ session, state }: { session: Session; state: AppState }) {
  if (session.kind !== 'strength')
    return (
      <section className="card card-pad flex items-center gap-4">
        <KindTile kind={session.kind} />
        <p className="text-muted-foreground">
          {session.kind === 'rest'
            ? 'A rest day in your plan.'
            : 'Pick any type of cardio and log it when this day comes up.'}
        </p>
      </section>
    );
  return (
    <section className="card rows">
      {session.entries.map(entry => {
        const previous = lastEntry(state, entry.exerciseId, session.templateId)?.entry.sets.filter(s => s.completed);
        const id = canonicalExerciseId(state, entry.exerciseId),
          note = state.library.find(e => e.id === id)?.note;
        return (
          <div key={entry.id}>
            <div className="min-w-0 flex-1">
              <h3 className="exercise-name">{entry.name}</h3>
              <p className="hint num">{previous?.length ? `Last time ${list(previous)}` : 'Not logged yet'}</p>
              {note && <p className="text-[14px] mt-1 whitespace-pre-wrap">{note}</p>}
            </div>
            <span className="row-value num">
              {entry.sets.length} {entry.sets.length === 1 ? 'set' : 'sets'}
            </span>
          </div>
        );
      })}
    </section>
  );
}
