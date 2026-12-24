import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Segmented, Sheet } from './kit';
import { muscleName, type Muscle } from '@/lib/muscles';
import { loggedVolume, plannedVolume } from '@/lib/volume';
import { allPlans, type AppState, type Plan } from '@/lib/workouts';

/** The smallest weekly amount with detectable growth in the paper cited in lib/muscles.ts. */
const MINIMUM = 4;
const text = (n: number) => String(Math.round(n * 10) / 10);
type View = 'week' | 'month' | 'plan';
/** Weekly sets per muscle: logged, or only planned when a plan is passed in. */
export default function MuscleVolume({
  state,
  plan,
  onClose,
  onMuscles,
}: {
  state: AppState;
  plan?: Pick<Plan, 'name' | 'days'>;
  onClose: () => void;
  onMuscles: (exerciseId: string) => void;
}) {
  const [view, setView] = useState<View>(plan ? 'plan' : 'month'),
    [open, setOpen] = useState<Muscle | null>(null),
    shown = plan ?? allPlans(state)[0];
  const { rows, missing } = useMemo(
    () => (view === 'plan' ? plannedVolume(state, shown.days) : loggedVolume(state, view === 'week' ? 7 : 28)),
    [state.history, state.library, state.templates, shown.days, view],
  );
  const top = Math.max(12, ...rows.map(r => r.sets)),
    empty = rows.every(r => !r.sets);
  return (
    <Sheet
      tall
      title="Weekly sets by muscle"
      description={plan ? `What ${plan.name} adds up to if you do one day of it each day.` : undefined}
      onClose={onClose}
    >
      <div className="grid gap-4">
        {!plan && (
          <Segmented<View>
            label="Time range"
            value={view}
            onChange={setView}
            options={[
              { id: 'month', name: '4-week average' },
              { id: 'week', name: 'Last 7 days' },
              { id: 'plan', name: 'Planned' },
            ]}
          />
        )}
        {!plan && view === 'plan' && (
          <p className="hint">What {shown.name} adds up to if you do one day of it each day.</p>
        )}
        {empty ? (
          <p className="hint text-center py-8">
            {view === 'plan' ? 'This plan has no strength sets yet.' : 'No sets logged in this period.'}
          </p>
        ) : (
          <div>
            {rows.map(r => {
              const low = r.sets < MINIMUM,
                expanded = open === r.muscle;
              return (
                <div key={r.muscle} className="volume-item">
                  <button
                    type="button"
                    className="volume-row"
                    aria-expanded={expanded}
                    aria-label={`${muscleName[r.muscle]}, ${text(r.sets)} sets a week${low ? ', low' : ''}`}
                    disabled={!r.from.length}
                    onClick={() => setOpen(expanded ? null : r.muscle)}
                  >
                    <span className="volume-name">{muscleName[r.muscle]}</span>
                    <span className="volume-track">
                      <span className={low ? 'is-low' : ''} style={{ width: `${(r.sets / top) * 100}%` }} />
                      <i style={{ left: `${(MINIMUM / top) * 100}%` }} />
                    </span>
                    <span className="num volume-value">{text(r.sets)}</span>
                    <ChevronDown
                      size={16}
                      className={`text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''} ${r.from.length ? '' : 'invisible'}`}
                    />
                  </button>
                  {expanded && (
                    <ul className="volume-from">
                      {r.from.map(f => (
                        <li key={f.id}>
                          <button type="button" onClick={() => onMuscles(f.id)}>
                            <span className="min-w-0 truncate">
                              {f.name}
                              {f.half ? ' (½)' : ''}
                            </span>
                            <span className="num">{text(f.sets)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {missing.length > 0 && (
          <div className="notice">
            <span className="w-full">Not counted yet. Tap to choose muscles:</span>
            {missing.map(e => (
              <button type="button" key={e.id} className="chip" onClick={() => onMuscles(e.id)}>
                <span className="truncate">{e.name}</span>
              </button>
            ))}
          </div>
        )}
        <div className="hint grid gap-2">
          <p>
            The line marks {MINIMUM} sets a week, about the least that shows measurable growth. 5–10 gives the most
            growth per set. More still helps, but each extra set adds less.
          </p>
          <p>
            The main muscle in an exercise counts as 1 set and helpers count as ½. Every set you check off counts, so
            leave warm-ups unchecked.
          </p>
          <p>
            Based on{' '}
            <a className="underline" href="https://doi.org/10.1007/s40279-025-02344-w" target="_blank" rel="noreferrer">
              Pelland et al., Sports Medicine 2026
            </a>
            .
          </p>
        </div>
      </div>
    </Sheet>
  );
}
