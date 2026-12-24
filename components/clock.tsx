import { useEffect, useState } from 'react';
import { Pause, Play, X } from 'lucide-react';
import type { AppState } from '@/lib/workouts';

// Only these small pieces re-render each second, not the whole notebook.
function useNow(active: boolean, every = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, every);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [active, every]);
  return now;
}
export const timeText = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const secondsLeft = (timer: AppState['timer'], now = Date.now()) =>
  timer.endsAt ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : timer.pausedRemaining;
export function Countdown({ timer, fallback = 0 }: { timer: AppState['timer']; fallback?: number }) {
  const now = useNow(!!timer.endsAt, 250);
  return <>{timeText(secondsLeft(timer, now) ?? fallback)}</>;
}
export function Elapsed({ since }: { since: string }) {
  const minutes = Math.max(0, Math.floor((useNow(true, 10000) - new Date(since).getTime()) / 60000)),
    hours = Math.floor(minutes / 60);
  return (
    <span>
      {hours >= 24
        ? `Started ${new Date(since).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
        : hours
          ? `${hours}h ${minutes % 60}m`
          : `${minutes} min`}
    </span>
  );
}
export function TimerDock({
  timer,
  done,
  onOpen,
  onToggle,
  onAdd,
  onDismiss,
}: {
  timer: AppState['timer'];
  done: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onAdd: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className={`dock ${done ? 'is-done' : ''}`}>
      <button type="button" className="flex-1 min-w-0 text-left" onClick={onOpen} aria-label="Open rest timer">
        <span className="block text-[12.5px] font-semibold opacity-75">
          {done ? 'Rest over' : timer.pausedRemaining !== null ? 'Paused' : 'Resting'}
        </span>
        <span className="num dock-time block">{done ? 'Next set' : <Countdown timer={timer} />}</span>
      </button>
      {!done && (
        <>
          <button
            type="button"
            className="num h-11 px-3 rounded-full text-[15px] font-semibold"
            aria-label="Add 30 seconds"
            onClick={onAdd}
          >
            +30s
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={timer.endsAt ? 'Pause timer' : 'Resume timer'}
            onClick={onToggle}
          >
            {timer.endsAt ? <Pause size={20} /> : <Play size={20} />}
          </button>
        </>
      )}
      <button type="button" className="icon-btn" aria-label="Dismiss timer" onClick={onDismiss}>
        <X size={20} />
      </button>
    </div>
  );
}
