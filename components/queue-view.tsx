import { CalendarCog, ListOrdered, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { WorkoutActions } from '@/hooks/use-workout-actions';
import type { AppState } from '@/lib/workouts';
import QueueList from './queue-list';

type Props = {
  state: AppState;
  actions: WorkoutActions;
  onPreview: (queueId: string) => void;
  onAdd: () => void;
  onRestart: () => void;
  onPlans: () => void;
};
export default function QueueView({ state, actions, onPreview, onAdd, onRestart, onPlans }: Props) {
  const { draft, queue } = state;
  const buttons = [
    { name: 'Add', Icon: Plus, run: onAdd },
    { name: 'Restart', Icon: RotateCcw, run: onRestart },
    { name: 'Plans', Icon: CalendarCog, run: onPlans },
  ];
  return (
    <div className="stack">
      <div className="grid grid-cols-3 gap-2">
        {buttons.map(({ name, Icon, run }) => (
          <Button key={name} variant="outline" className="px-2" onClick={run}>
            <Icon size={18} />
            {name}
          </Button>
        ))}
      </div>
      {queue.length ? (
        <QueueList
          items={queue}
          templates={state.templates}
          currentId={draft?.queueId ?? null}
          activeId={draft?.startedAt ? draft.queueId : null}
          onReorder={actions.reorderQueue}
          onRemove={actions.removeFromQueue}
          onRepeat={actions.repeatInQueue}
          onChoose={actions.choose}
          onPreview={onPreview}
        />
      ) : (
        <section className="card empty">
          <ListOrdered size={34} className="text-primary" />
          <h2>Nothing in your queue</h2>
          <p>Restart your plan, or add a saved workout.</p>
        </section>
      )}
      <p className="hint px-1">
        Tap a workout for options, drag the handle to reorder, or swipe left to remove. Your plan starts over after the
        last one.
      </p>
    </div>
  );
}
