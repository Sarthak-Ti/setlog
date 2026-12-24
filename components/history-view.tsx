import { useMemo, useState } from 'react';
import { ChartNoAxesColumn, ChevronRight, History } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DailySummary } from './cloud-panel';
import { KindTile } from './kit';
import { dayDate, monthName } from '@/lib/format';
import { setCount, volume, type AppState, type Session } from '@/lib/workouts';

const PAGE = 50;
export default function HistoryView({
  state,
  onSession,
  onVolume,
}: {
  state: AppState;
  onVolume: () => void;
  onSession: (session: Session) => void;
}) {
  const [filter, setFilter] = useState('all'),
    [limit, setLimit] = useState(PAGE);
  const totals = useMemo(
    () => ({
      workouts: state.history.filter(s => s.kind !== 'rest').length,
      sets: state.history.reduce((n, s) => n + setCount(s), 0),
      cardio: Math.round(state.history.reduce((n, s) => n + (s.kind === 'cardio' ? (s.cardio.duration ?? 0) : 0), 0)),
    }),
    [state.history],
  );
  const types = useMemo(() => {
    const used = new Set(state.history.map(s => s.templateId));
    return state.templates.filter(t => used.has(t.id));
  }, [state.history, state.templates]);
  const shown = state.history.filter(s => filter === 'all' || s.templateId === filter),
    months: { name: string; sessions: Session[] }[] = [];
  for (const s of shown.slice(0, limit)) {
    const name = monthName(s.completedAt!);
    if (months.at(-1)?.name !== name) months.push({ name, sessions: [] });
    months.at(-1)!.sessions.push(s);
  }
  if (!state.history.length)
    return (
      <section className="card empty">
        <History className="text-primary" size={34} />
        <h2>No workouts yet</h2>
        <p>Finish a workout and it will show up here.</p>
      </section>
    );
  return (
    <div className="stack">
      <section className="card stats" aria-label="All-time totals">
        <div>
          <strong className="num">{totals.workouts.toLocaleString()}</strong>
          <span className="hint">workouts</span>
        </div>
        <div>
          <strong className="num">{totals.sets.toLocaleString()}</strong>
          <span className="hint">sets</span>
        </div>
        <div>
          <strong className="num">{totals.cardio.toLocaleString()}</strong>
          <span className="hint">cardio min</span>
        </div>
      </section>
      <button type="button" className="card card-pad flex items-center gap-3 text-left w-full" onClick={onVolume}>
        <span className="tile">
          <ChartNoAxesColumn size={20} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold">Weekly sets by muscle</span>
          <span className="hint block">See what you train most and least</span>
        </span>
        <ChevronRight size={17} className="text-muted-foreground shrink-0" />
      </button>
      <DailySummary />
      <div className="chips" role="group" aria-label="Filter workout history">
        {[{ id: 'all', name: 'All', kind: 'strength' }, ...types].map(t => (
          <button
            type="button"
            key={t.id}
            className="chip"
            data-kind={t.kind}
            aria-pressed={filter === t.id}
            onClick={() => {
              setFilter(t.id);
              setLimit(PAGE);
            }}
          >
            {t.name}
          </button>
        ))}
      </div>
      {months.map(m => (
        <section key={m.name}>
          <h2 className="section-title px-1">{m.name}</h2>
          <div className="card rows">
            {m.sessions.map(s => (
              <button type="button" key={s.id} className="history-row" onClick={() => onSession(s)}>
                <KindTile kind={s.kind} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold truncate">{s.name}</span>
                  <span className="hint block truncate">
                    {dayDate(s.completedAt!)}
                    {s.kind === 'strength'
                      ? ` · ${setCount(s)} ${setCount(s) === 1 ? 'set' : 'sets'}`
                      : s.kind === 'cardio'
                        ? ` · ${s.cardio.activity}`
                        : ''}
                  </span>
                </span>
                {s.kind !== 'rest' && (
                  <span className="row-value num">
                    {s.kind === 'strength' ? `${volume(s).toLocaleString()} lbs` : `${s.cardio.duration} min`}
                  </span>
                )}
                <ChevronRight size={17} className="text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        </section>
      ))}
      {!shown.length && <p className="hint text-center p-8">No sessions of this type.</p>}
      {shown.length > limit && (
        <Button variant="outline" onClick={() => setLimit(n => n + PAGE)}>
          Show {Math.min(PAGE, shown.length - limit)} more
        </Button>
      )}
      <p className="hint px-1">Pounds are weight × reps for the whole workout. Per-hand weights aren’t doubled.</p>
    </div>
  );
}
