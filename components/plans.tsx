import { useState } from 'react';
import { CalendarCog, Check, ChevronRight, Copy, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActionSheet, Sheet } from './kit';
import { allPlans, errorText, freshDays, uid, type AppState, type Plan } from '@/lib/workouts';

type Panel = { type: 'menu' | 'rename'; id: string } | { type: 'new'; from: string | null };
export default function Plans({
  state,
  onClose,
  onEdit,
  onSwitch,
  onRename,
  onDelete,
}: {
  state: AppState;
  onClose: () => void;
  onEdit: (plan: Plan, isNew: boolean) => void;
  onSwitch: (id: string) => void;
  onRename: (plan: Plan, name: string) => void;
  onDelete: (plan: Plan) => void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null),
    plans = allPlans(state),
    current = plans[0];
  const strength = (p: Plan) =>
    p.days.filter(d => state.templates.find(t => t.id === d.templateId)?.kind === 'strength').length;
  const plan = panel && 'id' in panel ? plans.find(p => p.id === panel.id) : undefined;
  return (
    <Sheet
      title="Plans"
      description="Your queue follows the plan you’re using. The others are kept for later."
      onClose={onClose}
      footer={
        <Button variant="outline" className="flex-1" onClick={() => setPanel({ type: 'new', from: null })}>
          <Plus size={18} />
          New plan
        </Button>
      }
    >
      <div className="choices">
        {plans.map(p => (
          <button type="button" className="choice" key={p.id} onClick={() => setPanel({ type: 'menu', id: p.id })}>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate">{p.name}</span>
                {p.id === current.id && <span className="badge shrink-0">In use</span>}
              </span>
              <span className="hint block">
                {p.days.length} {p.days.length === 1 ? 'day' : 'days'} · {strength(p)} strength
              </span>
            </span>
            <ChevronRight size={17} className="text-muted-foreground shrink-0" />
          </button>
        ))}
      </div>
      {panel?.type === 'menu' && plan && (
        <ActionSheet
          title={plan.name}
          onClose={() => setPanel(null)}
          actions={[
            ...(plan.id === current.id
              ? []
              : [
                  {
                    label: 'Switch to this plan',
                    detail: `${current.name} stays saved`,
                    icon: <Play size={20} />,
                    run: () => onSwitch(plan.id),
                  },
                ]),
            { label: 'Edit days', icon: <CalendarCog size={20} />, run: () => onEdit(plan, false) },
            { label: 'Rename', icon: <Pencil size={20} />, run: () => setPanel({ type: 'rename', id: plan.id }) },
            { label: 'Make a copy', icon: <Copy size={20} />, run: () => setPanel({ type: 'new', from: plan.id }) },
            ...(plan.id === current.id
              ? []
              : [{ label: 'Delete', icon: <Trash2 size={20} />, danger: true, run: () => onDelete(plan) }]),
          ]}
        />
      )}
      {panel?.type === 'rename' && plan && (
        <NameSheet
          title="Rename plan"
          start={plan.name}
          action="Save name"
          onClose={() => setPanel(null)}
          onDone={name => onRename(plan, name)}
        />
      )}
      {panel?.type === 'new' && (
        <NewPlan
          plans={plans}
          from={panel.from}
          onClose={() => setPanel(null)}
          onDone={plan => {
            setPanel(null);
            onEdit(plan, true);
          }}
        />
      )}
    </Sheet>
  );
}
function NameSheet({
  title,
  start,
  action,
  onClose,
  onDone,
}: {
  title: string;
  start: string;
  action: string;
  onClose: () => void;
  onDone: (name: string) => void;
}) {
  const [name, setName] = useState(start),
    [error, setError] = useState('');
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={e => {
          e.preventDefault();
          try {
            onDone(name);
            onClose();
          } catch (e) {
            setError(errorText(e));
          }
        }}
      >
        <input
          data-autofocus
          className="field"
          aria-label="Plan name"
          maxLength={100}
          autoComplete="off"
          value={name}
          onChange={e => {
            setName(e.target.value);
            setError('');
          }}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={!name.trim() || name.trim() === start}>
          {action}
        </Button>
      </form>
    </Sheet>
  );
}
function NewPlan({
  plans,
  from,
  onClose,
  onDone,
}: {
  plans: Plan[];
  from: string | null;
  onClose: () => void;
  onDone: (plan: Plan) => void;
}) {
  const [name, setName] = useState(''),
    [source, setSource] = useState(from),
    clean = name.trim().replace(/\s+/g, ' '),
    taken = plans.some(p => p.name.toLowerCase() === clean.toLowerCase());
  const options = [
    { id: null as string | null, name: 'Empty', detail: 'Add days one at a time' },
    ...plans.map(p => ({
      id: p.id as string | null,
      name: `Copy of ${p.name}`,
      detail: `${p.days.length} days to change as you like`,
    })),
  ];
  return (
    <Sheet title="New plan" onClose={onClose}>
      <form
        className="grid gap-5"
        onSubmit={e => {
          e.preventDefault();
          if (clean && !taken)
            onDone({ id: uid(), name: clean, days: freshDays(plans.find(p => p.id === source)?.days ?? []) });
        }}
      >
        <label>
          <span className="label">Name</span>
          <input
            data-autofocus
            className="field"
            aria-label="Plan name"
            placeholder="Upper / lower, travel, deload…"
            maxLength={100}
            autoComplete="off"
            value={name}
            onChange={e => setName(e.target.value)}
          />
          {taken && (
            <span role="alert" className="text-sm text-destructive block mt-2">
              Another plan already has this name.
            </span>
          )}
        </label>
        <div role="group" aria-label="Start from">
          <span className="label">Start from</span>
          <div className="choices">
            {options.map(o => (
              <button
                type="button"
                key={o.id ?? 'empty'}
                className="choice"
                aria-pressed={source === o.id}
                onClick={() => setSource(o.id)}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.name}</span>
                  <span className="hint block">{o.detail}</span>
                </span>
                {source === o.id && <Check size={19} className="text-primary" />}
              </button>
            ))}
          </div>
        </div>
        <Button type="submit" disabled={!clean || taken}>
          Continue
        </Button>
      </form>
    </Sheet>
  );
}
