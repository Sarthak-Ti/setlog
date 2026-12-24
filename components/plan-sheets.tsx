import { lazy, Suspense } from 'react';
import { toast } from 'sonner';
import type { Notebook } from '@/hooks/use-notebook';
import { attempt, type WorkoutActions } from '@/hooks/use-workout-actions';
import { equal } from '@/lib/sync-merge';
import {
  allPlans,
  deletePlan,
  restartPlan,
  savePlan,
  usePlan as switchPlan,
  type AppState,
  type Plan,
  type PlanDay,
  type Session,
} from '@/lib/workouts';
import { discardQuestion, type Ask } from './confirm-dialog';
import RestartQueue from './restart-queue';
const Plans = lazy(() => import('./plans'));
const OverallPlan = lazy(() => import('./overall-plan'));

/** Which plan screens are open. They stack: the list, then the editor, then the day to start from. */
export type PlanScreens = {
  list?: boolean;
  editing?: { plan: Plan; isNew: boolean };
  /** Choose the day to start from, in this plan or (when `restart` is set) the one in use. */
  switchTo?: string;
  restart?: boolean;
};
type Props = {
  notebook: Notebook;
  actions: WorkoutActions;
  ask: Ask;
  screens: PlanScreens;
  onScreens: (change: (screens: PlanScreens) => PlanScreens) => void;
  /** The queue was replaced, so go to its first workout. */
  onRestarted: () => void;
  onSession: (session: Session) => void;
  onMuscles: (exerciseId: string) => void;
};
export default function PlanSheets(props: Props) {
  const { notebook, actions, ask, screens, onScreens, onRestarted, onSession, onMuscles } = props,
    { commit, commitWithUndo } = notebook,
    state = notebook.state!,
    plans = allPlans(state),
    { editing, switchTo } = screens;

  const startFrom = (dayId: string, day: number, prepare: (s: AppState) => AppState, switched?: Plan) => {
    const message = switched ? `Switched to ${switched.name}` : `Queue restarted from Day ${day}`;
    commitWithUndo(s => restartPlan(prepare(s), dayId), message);
    onScreens(() => ({}));
    onRestarted();
  };
  /** Save the edited days, unless the plan changed somewhere else in the meantime. */
  const saveDays = (s: AppState, days: PlanDay[], original: PlanDay[]) => {
    const { plan, isNew } = editing!;
    if (isNew) return savePlan(s, { ...plan, days });
    const now = allPlans(s).find(p => p.id === plan.id);
    if (!now || !equal(now.days, original))
      throw new Error('This plan changed elsewhere. Close and reopen it before saving.');
    return savePlan(s, { ...now, days });
  };
  const askDelete = (plan: Plan) =>
    ask({
      title: `Delete ${plan.name}?`,
      description: 'Its days are removed. Your workouts, exercises and history stay.',
      action: 'Delete plan',
      danger: true,
      run: () => attempt(() => void commitWithUndo(s => deletePlan(s, plan.id), `${plan.name} deleted`)),
    });
  const openSwitch = (id: string) => onScreens(s => ({ ...s, switchTo: id }));

  return (
    <>
      <Suspense fallback={null}>
        {screens.list && (
          <Plans
            state={state}
            onClose={() => onScreens(s => ({ ...s, list: false }))}
            onEdit={(plan, isNew) => onScreens(s => ({ ...s, editing: { plan, isNew } }))}
            onSwitch={openSwitch}
            onRename={(plan, name) => {
              commit(s => savePlan(s, { ...allPlans(s).find(p => p.id === plan.id)!, name }));
            }}
            onDelete={askDelete}
          />
        )}
        {editing && (
          <OverallPlan
            key={editing.plan.id}
            state={state}
            plan={editing.plan}
            isNew={editing.isNew}
            active={editing.plan.id === plans[0].id}
            onDiscard={run => ask(discardQuestion(run))}
            onClose={() => onScreens(s => ({ ...s, editing: undefined }))}
            onSession={onSession}
            onCreateWorkout={(name, ids) => actions.createWorkout(name, ids, true)}
            onCreateExercise={actions.createExercise}
            onMuscles={onMuscles}
            onSave={async (days, original) => {
              const { plan, isNew } = editing;
              await commit(s => saveDays(s, days, original));
              if (!isNew) toast.success('Plan saved');
              else
                toast.success(`${plan.name} saved`, {
                  duration: 8000,
                  action: { label: 'Switch to it', onClick: () => openSwitch(plan.id) },
                });
            }}
            onRestart={(days, original, dayId) => {
              const { plan } = editing,
                day = days.findIndex(d => d.id === dayId) + 1,
                inUse = plan.id === plans[0].id;
              ask({
                title: inUse ? `Restart from day ${day}?` : `Switch to ${plan.name}?`,
                description: `This saves the plan and starts a new cycle from day ${day}. The rest of your queue and any unfinished workout will be replaced. Your history stays.`,
                action: inUse ? 'Restart queue' : 'Switch plan',
                run: () =>
                  attempt(() => {
                    const prepare = (s: AppState) => switchPlan(saveDays(s, days, original), plan.id);
                    startFrom(dayId, day, prepare, inUse ? undefined : plan);
                  }),
              });
            }}
          />
        )}
      </Suspense>
      {(screens.restart || switchTo) && (
        <RestartQueue
          state={state}
          planId={switchTo}
          onClose={() => onScreens(s => ({ ...s, restart: false, switchTo: undefined }))}
          onRestart={(dayId, day) =>
            attempt(() => {
              const plan = plans.find(p => p.id === switchTo);
              startFrom(dayId, day, s => (plan ? switchPlan(s, plan.id) : s), plan);
            })
          }
        />
      )}
    </>
  );
}
