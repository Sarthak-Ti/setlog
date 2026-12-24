import { ChoiceList, Sheet } from './kit';
import { activeExercises, canonicalExerciseId, type AppState } from '@/lib/workouts';

/** onSelect receives a null id when the typed name should become a new exercise. */
export default function ExercisePicker({
  state,
  swapping,
  onClose,
  onSelect,
}: {
  state: AppState;
  swapping: boolean;
  onClose: () => void;
  onSelect: (id: string | null, name: string) => void;
}) {
  const items = activeExercises(state).map(e => ({
    id: e.id,
    name: e.name,
    also: state.library.filter(a => a.mergedInto && canonicalExerciseId(state, a.id) === e.id).map(a => a.name),
  }));
  return (
    <Sheet tall title={swapping ? 'Swap exercise' : 'Add exercise'} onClose={onClose}>
      <ChoiceList
        search
        placeholder="Search, or name a new exercise…"
        items={items}
        onPick={id => onSelect(id, '')}
        create={{
          label: name => `Create “${name}”`,
          detail: 'Saved for future workouts too',
          run: name => onSelect(null, name),
        }}
      />
    </Sheet>
  );
}
