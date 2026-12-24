import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { prettyDate as date, shortDate } from '@/lib/format';
import { axisTicks } from '@/lib/chart';
import type { Session, exerciseHistory } from '@/lib/workouts';

export type Metric = 'weight' | 'volume' | 'reps';
type Point = ReturnType<typeof exerciseHistory>[number];
const unit: Record<Metric, string> = { weight: 'lbs', volume: 'lbs volume', reps: 'reps' };
const HEIGHT = 220,
  TOP = 16,
  BOTTOM = 188,
  RIGHT = 14;

/** Points run oldest to newest. Tap or drag anywhere to read the nearest one. */
export default function ProgressChart({
  points,
  metric,
  name,
  onSession,
}: {
  points: Point[];
  metric: Metric;
  name: string;
  onSession: (session: Session) => void;
}) {
  const box = useRef<HTMLDivElement>(null),
    [width, setWidth] = useState(0),
    [picked, setPicked] = useState<string | null>(null);
  // Draw at real pixel size so labels stay readable on a phone.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const found = points.findIndex(p => p.session.id === picked),
    at = found < 0 ? points.length - 1 : found,
    point = points[at],
    before = points[at - 1];
  const ticks = axisTicks(points.map(p => p[metric])),
    low = ticks[0],
    high = ticks.at(-1)!;
  const labels = ticks.map(t => t.toLocaleString()),
    left = Math.max(...labels.map(l => l.length)) * 7.5 + 12;
  const x = (i: number) =>
    points.length === 1
      ? (left + width - RIGHT) / 2
      : left + 8 + (i * (width - RIGHT - left - 8)) / (points.length - 1);
  const y = (v: number) => BOTTOM - ((BOTTOM - TOP) * (v - low)) / (high - low);
  const choose = (i: number) => setPicked(points[Math.max(0, Math.min(points.length - 1, i))].session.id);
  const nearest = (e: ReactPointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    choose(best);
  };
  const delta = before ? Math.round((point[metric] - before[metric]) * 100) / 100 : 0;
  return (
    <div>
      <div ref={box} className="mt-4">
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            className="progress-chart"
            role="img"
            aria-label={`${name}: ${unit[metric]} over ${points.length} sessions. Use the previous and next buttons for exact values.`}
            onPointerDown={e => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              nearest(e);
            }}
            onPointerMove={e => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) nearest(e);
            }}
          >
            {ticks.map((t, i) => (
              <g key={t}>
                <line x1={left} y1={y(t)} x2={width - RIGHT} y2={y(t)} stroke="var(--border)" />
                <text x={left - 8} y={y(t) + 4} textAnchor="end">
                  {labels[i]}
                </text>
              </g>
            ))}
            <line
              x1={x(at)}
              x2={x(at)}
              y1={TOP}
              y2={BOTTOM}
              stroke="var(--primary)"
              strokeOpacity=".45"
              strokeDasharray="3 4"
            />
            <polyline
              points={points.map((p, i) => `${x(i)},${y(p[metric])}`).join(' ')}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {points.length <= 40 &&
              points.map((p, i) => (
                <circle key={p.session.id} cx={x(i)} cy={y(p[metric])} r="4.5" fill="var(--primary)" />
              ))}
            <circle
              cx={x(at)}
              cy={y(point[metric])}
              r="8"
              fill="var(--card)"
              stroke="var(--primary)"
              strokeWidth="3.5"
            />
            {points.length === 1 ? (
              <text x={x(0)} y={HEIGHT - 8} textAnchor="middle">
                {date(points[0].session.completedAt!)}
              </text>
            ) : (
              <>
                <text x={left} y={HEIGHT - 8}>
                  {date(points[0].session.completedAt!)}
                </text>
                <text x={width - RIGHT} y={HEIGHT - 8} textAnchor="end">
                  {date(points.at(-1)!.session.completedAt!)}
                </text>
              </>
            )}
          </svg>
        )}
      </div>
      <div className="chart-detail">
        <button
          type="button"
          className="icon-btn"
          aria-label="Previous point"
          disabled={at === 0}
          onClick={() => choose(at - 1)}
        >
          <ChevronLeft size={20} />
        </button>
        <div className="min-w-0 flex-1 text-center" aria-live="polite">
          <p className="hint">
            {date(point.session.completedAt!)} · {point.session.name}
          </p>
          <p className="num text-[26px] font-bold leading-tight">
            {point[metric].toLocaleString()} <span className="text-base font-semibold">{unit[metric]}</span>
          </p>
          {before && (
            <p className="hint">
              {delta
                ? `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta).toLocaleString()} from ${shortDate(before.session.completedAt!)}`
                : `Same as ${shortDate(before.session.completedAt!)}`}
            </p>
          )}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Next point"
          disabled={at === points.length - 1}
          onClick={() => choose(at + 1)}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <p className="num text-center text-[15px] mt-3">{point.sets.map(s => `${s.weight} × ${s.reps}`).join(' · ')}</p>
      <Button variant="outline" className="w-full mt-3" onClick={() => onSession(point.session)}>
        Open this workout
      </Button>
    </div>
  );
}
