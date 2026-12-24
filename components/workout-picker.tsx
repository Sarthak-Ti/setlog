import { useState } from 'react';
import { ChoiceList, Sheet } from './kit';
import NewWorkout from './new-workout';
import type { AppState } from '@/lib/workouts';

export default function WorkoutPicker({
  state,
  onClose,
  onAdd,
  onCreate,
  onCreateExercise,
}: {
  state: AppState;
  onClose: () => void;
  onAdd: (templateId: string) => boolean;
  onCreate: (name: string, exerciseIds: string[]) => string | null;
  onCreateExercise: (name: string) => string | null;
}) {
  const [creating, setCreating] = useState<string | null>(null);
  if (creating !== null)
    return (
      <NewWorkout
        state={state}
        name={creating}
        action="Save"
        description="Pick exercises in the order you’ll do them. It’s saved to your workouts, ready to add to your queue."
        onBack={() => setCreating(null)}
        onClose={onClose}
        onCreateExercise={onCreateExercise}
        onSave={(name, ids) => {
          if (onCreate(name, ids)) onClose();
        }}
      />
    );
  return (
    <Sheet tall title="Add workout" description="Goes to the end of your queue." onClose={onClose}>
      <ChoiceList
        search
        placeholder="Search, or name a new workout…"
        items={state.templates.map(t => ({ id: t.id, name: t.name, detail: t.focus, kind: t.kind }))}
        onPick={id => {
          if (onAdd(id)) onClose();
        }}
        create={{ label: n => `Create “${n}”`, detail: 'Choose its exercises next', run: setCreating }}
      />
      <p className="hint mt-4">To make a new workout, type its name.</p>
    </Sheet>
  );
}
