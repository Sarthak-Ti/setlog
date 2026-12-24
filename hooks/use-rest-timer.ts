import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { secondsLeft } from '@/components/clock';
import type { AppState } from '@/lib/workouts';
import type { Notebook } from './use-notebook';

export const stopTimer = (s: AppState): AppState => ({
  ...s,
  timer: { ...s.timer, endsAt: null, pausedRemaining: null },
});
/** The rest countdown, including the alert when it ends. */
export function useRestTimer({ state, latest, commit }: Notebook) {
  const [done, setDone] = useState(false),
    audio = useRef<AudioContext | null>(null),
    fired = useRef<number | null>(null);
  /** Browsers only allow sound after a tap, so this runs whenever a timer starts. */
  const enableAudio = () => {
    try {
      const Audio = window.AudioContext || (window as any).webkitAudioContext;
      if (!Audio) return;
      audio.current ??= new Audio();
      audio.current?.resume();
    } catch {}
  };
  const chime = useCallback(() => {
    try {
      const context = audio.current;
      if (!context) return;
      const tone = context.createOscillator(),
        gain = context.createGain();
      tone.connect(gain);
      gain.connect(context.destination);
      tone.frequency.value = 740;
      gain.gain.setValueAtTime(0.08, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.5);
      tone.start();
      tone.stop(context.currentTime + 0.5);
    } catch {}
  }, []);

  const endsAt = state?.timer.endsAt ?? null;
  useEffect(() => {
    if (!endsAt) return;
    const check = () => {
      if (Date.now() < endsAt || fired.current === endsAt || !latest()) return;
      fired.current = endsAt;
      commit(stopTimer);
      // Reopening the app long after a rest ended is not worth an alert.
      if (Date.now() - endsAt > 5 * 60000) return;
      const { vibration, sound } = latest().settings;
      if (vibration && navigator.vibrate) navigator.vibrate([200, 100, 200]);
      if (sound) chime();
      setDone(true);
      toast('Rest complete. Ready for your next set.');
    };
    const id = setTimeout(check, Math.max(0, endsAt - Date.now()) + 20);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [endsAt, latest, commit, chime]);

  const start = (seconds: number) => {
    enableAudio();
    setDone(false);
    fired.current = null;
    commit(s => ({ ...s, timer: { duration: seconds, endsAt: Date.now() + seconds * 1000, pausedRemaining: null } }));
  };
  return {
    done,
    active: !!state && (!!state.timer.endsAt || state.timer.pausedRemaining !== null || done),
    clearDone: () => setDone(false),
    start,
    togglePause: () => {
      const left = secondsLeft(latest().timer) ?? 0;
      if (latest().timer.endsAt) commit(s => ({ ...s, timer: { ...s.timer, endsAt: null, pausedRemaining: left } }));
      else start(left || 90);
    },
    addHalfMinute: () =>
      commit(s => ({
        ...s,
        timer: s.timer.endsAt
          ? { ...s.timer, endsAt: s.timer.endsAt + 30000 }
          : { ...s.timer, pausedRemaining: (s.timer.pausedRemaining ?? 0) + 30 },
      })),
    dismiss: () => {
      setDone(false);
      commit(stopTimer);
    },
    previewSound: () => {
      enableAudio();
      chime();
    },
  };
}
export type RestTimer = ReturnType<typeof useRestTimer>;
