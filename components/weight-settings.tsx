import { Segmented, Sheet, Toggle } from './kit';
import type { Entry } from '@/lib/workouts';

type Props = {
  entry: Entry;
  onClose: () => void;
  onStep: (step: number) => void;
  onPerHand: (perHand: boolean) => void;
};
export default function WeightSettings({ entry, onClose, onStep, onPerHand }: Props) {
  const steps = [...new Set([1, 2.5, 5, 10, entry.step])].sort((a, b) => a - b);
  return (
    <Sheet title="Weight settings" description={entry.name} onClose={onClose}>
      <p className="label">+ and − change weight by</p>
      <Segmented
        label="Weight step"
        value={entry.step}
        onChange={onStep}
        options={steps.map(n => ({ id: n, name: `${n} lbs` }))}
      />
      <div className="mt-3">
        <Toggle
          label="Weight is per hand"
          detail="For dumbbells, log the weight of one. Applies to past sessions too, without changing the numbers."
          checked={entry.perHand}
          onChange={onPerHand}
        />
      </div>
    </Sheet>
  );
}
