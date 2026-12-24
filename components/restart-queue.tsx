import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChoiceList, Sheet } from './kit';
import { allPlans, type AppState } from '@/lib/workouts';

export default function RestartQueue({
  state,
  planId,
  onClose,
  onRestart,
}: {
  state: AppState;
  /** Another saved plan to switch to. */ planId?: string;
  onClose: () => void;
  onRestart: (dayId: string, day: number) => void;
}) {
  const plan = allPlans(state).find(p => p.id === planId),
    days = (plan ?? allPlans(state)[0]).days,
    [id, setId] = useState(days[0].id),
    at = Math.max(
      0,
      days.findIndex(d => d.id === id),
    );
  const items = days.map((d, i) => {
    const t = state.templates.find(t => t.id === d.templateId)!;
    return { id: d.id, name: t.name, detail: `Day ${i + 1}`, kind: t.kind };
  });
  return (
    <Sheet
      title={plan ? `Switch to ${plan.name}` : 'Restart queue'}
      description={
        plan
          ? 'This replaces what’s left in your queue. Your history and other plans stay.'
          : 'Start a fresh run of your plan from any day. Completed workouts stay in History.'
      }
      onClose={onClose}
      footer={
        <div className="grid gap-3 w-full">
          {state.draft?.startedAt && (
            <p role="alert" className="text-sm text-destructive">
              Your unfinished {state.draft.name} workout will be discarded.
            </p>
          )}
          <Button onClick={() => onRestart(days[at].id, at + 1)}>
            <RotateCcw size={18} />
            {plan ? 'Start' : 'Restart'} from Day {at + 1}
          </Button>
        </div>
      }
    >
      <ChoiceList search={false} items={items} value={days[at].id} onPick={setId} />
    </Sheet>
  );
}
