import { useState } from 'react';
import { Plus } from 'lucide-react';
import NumberField from './number-field';
import { ChoiceList, Sheet } from './kit';
import { cardioActivities, cleanActivity, suggestedActivities, type AppState, type Session } from '@/lib/workouts';

type Cardio = Session['cardio'];
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export default function CardioFields({
  value,
  onChange,
  state,
}: {
  value: Cardio;
  onChange: (value: Cardio) => void;
  state: AppState;
}) {
  const [adding, setAdding] = useState(false),
    [added, setAdded] = useState<string[]>([]);
  const types = [...cardioActivities(state), ...added, value.activity].reduce<string[]>(
    (all, x) => (all.some(y => same(x, y)) ? all : [...all, x]),
    [],
  );
  const pick = (activity: string) => {
    onChange({ ...value, activity });
    setAdding(false);
  };
  const add = (text: string) => {
    const clean = cleanActivity(text).slice(0, 40).trim();
    if (!clean) return;
    const label = types.find(t => same(t, clean)) ?? clean[0].toUpperCase() + clean.slice(1);
    setAdded(all => [...all, label]);
    pick(label);
  };
  const last = state.history.find(s => s.kind === 'cardio' && same(s.cardio.activity, value.activity))?.cardio;
  return (
    <div className="grid gap-4">
      <div className="chips wrap" role="group" aria-label="Cardio activity">
        {types.map(activity => (
          <button
            type="button"
            key={activity}
            className="chip"
            data-kind="cardio"
            aria-pressed={value.activity === activity}
            onClick={() => pick(activity)}
          >
            <span className="truncate">{activity}</span>
          </button>
        ))}
        <button
          type="button"
          className="chip"
          data-kind="cardio"
          aria-haspopup="dialog"
          onClick={() => setAdding(true)}
        >
          <Plus size={16} />
          Other
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2">
          <span className="label">Minutes</span>
          <NumberField
            className="big-input"
            placeholder="0"
            aria-label="Cardio duration in minutes"
            value={value.duration}
            onChange={duration => onChange({ ...value, duration })}
          />
        </label>
        <label>
          <span className="label">
            Distance <span className="font-normal text-muted-foreground">{value.unit}</span>
          </span>
          <NumberField
            className="big-input"
            placeholder="–"
            aria-label={`Cardio distance in ${value.unit}`}
            value={value.distance}
            onChange={distance => onChange({ ...value, distance })}
          />
        </label>
        <label>
          <span className="label">
            Avg heart rate <span className="font-normal text-muted-foreground">bpm</span>
          </span>
          <NumberField
            className="big-input"
            integer
            min={1}
            max={300}
            placeholder="–"
            aria-label="Average heart rate"
            value={value.heartRate}
            onChange={heartRate => onChange({ ...value, heartRate })}
          />
        </label>
      </div>
      <p className="hint">
        {last
          ? `Last ${value.activity}: ${last.duration} min${last.distance !== null ? ` · ${last.distance} ${last.unit}` : ''}${last.heartRate !== null ? ` · ${last.heartRate} bpm` : ''}. `
          : ''}
        Distance and heart rate are optional.
      </p>
      {adding && (
        <Sheet
          title="Another type of cardio"
          description="Once you log it, it stays in your list."
          onClose={() => setAdding(false)}
        >
          <ChoiceList
            search
            placeholder="Search, or type your own…"
            items={suggestedActivities
              .filter(s => !types.some(t => same(t, s)))
              .map(s => ({ id: s, name: s, kind: 'cardio' }))}
            onPick={add}
            create={{ label: name => `Add “${name.slice(0, 40)}”`, run: add }}
          />
        </Sheet>
      )}
    </div>
  );
}
