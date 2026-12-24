import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Segmented, Sheet } from './kit';
import { guessMuscles, muscleName, muscles, type Muscle, type MuscleMap } from '@/lib/muscles';
import { musclesOf } from '@/lib/volume';
import type { Exercise } from '@/lib/workouts';

/** Closing saves, so a note is never lost to a stray tap. */
export function NoteSheet({
  exercise,
  onClose,
  onSave,
}: {
  exercise: Exercise;
  onClose: () => void;
  onSave: (note: string) => void;
}) {
  const [text, setText] = useState(exercise.note ?? '');
  const done = () => {
    if (text.trim() !== (exercise.note ?? '')) onSave(text);
    onClose();
  };
  return (
    <Sheet
      title="Exercise note"
      description={`Shows every time you do ${exercise.name}.`}
      onClose={done}
      footer={
        <Button className="flex-1" onClick={done}>
          Done
        </Button>
      }
    >
      <textarea
        data-autofocus
        className="field"
        rows={4}
        maxLength={500}
        aria-label={`Note for ${exercise.name}`}
        placeholder="Seat height, grip, form cues…"
        value={text}
        onChange={e => setText(e.target.value)}
      />
    </Sheet>
  );
}
type Share = 'off' | 'half' | 'full';
export function MusclesSheet({
  exercise,
  onClose,
  onChange,
}: {
  exercise: Exercise;
  onClose: () => void;
  onChange: (muscles: MuscleMap | undefined) => void;
}) {
  const map = musclesOf(exercise),
    share = (m: Muscle): Share => (map.direct.includes(m) ? 'full' : map.indirect.includes(m) ? 'half' : 'off');
  const set = (m: Muscle, to: Share) => {
    const without = (all: Muscle[]) => all.filter(x => x !== m);
    onChange({
      direct: to === 'full' ? [...without(map.direct), m] : without(map.direct),
      indirect: to === 'half' ? [...without(map.indirect), m] : without(map.indirect),
    });
  };
  return (
    <Sheet
      tall
      title="Muscles worked"
      description={
        <>
          {exercise.name}. Choose <b>1</b> for the main movers and <b>½</b> for muscles that help.
        </>
      }
      onClose={onClose}
      footer={
        <Button className="flex-1" onClick={onClose}>
          Done
        </Button>
      }
    >
      {muscles.map(m => (
        <div className="setting" key={m}>
          <span>{muscleName[m]}</span>
          <div className="w-[168px] shrink-0">
            <Segmented<Share>
              label={`${muscleName[m]} share`}
              value={share(m)}
              onChange={to => set(m, to)}
              options={[
                { id: 'off', name: '–' },
                { id: 'half', name: '½' },
                { id: 'full', name: '1' },
              ]}
            />
          </div>
        </div>
      ))}
      {exercise.muscles && guessMuscles(exercise.name) && (
        <Button variant="ghost" size="sm" className="mt-3" onClick={() => onChange(undefined)}>
          Use the suggested muscles
        </Button>
      )}
    </Sheet>
  );
}
