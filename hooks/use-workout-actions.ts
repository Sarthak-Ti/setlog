import { toast } from 'sonner';
import type { Ask } from '@/components/confirm-dialog';
import {
  addExercise,
  appendWorkout,
  applyCycleEdits,
  chooseWorkout,
  createWorkoutTemplate,
  errorText,
  finishWorkout,
  makeDraft,
  makeEntry,
  removeQueueWorkout,
  resizeSets,
  saveDraftRoutine,
  setCount,
  takeExtraRest,
  toggleCompletedSet,
  type AppState,
  type Entry,
  type QueueItem,
  type Session,
  type WorkoutSet,
} from '@/lib/workouts';
import type { Notebook } from './use-notebook';
import { stopTimer, type RestTimer } from './use-rest-timer';

/** Run something that explains its own failures. */
export function attempt<T>(run: () => T): T | null {
  try {
    return run();
  } catch (e) {
    toast.error(errorText(e));
    return null;
  }
}
type Options = {
  notebook: Notebook;
  timer: RestTimer;
  ask: Ask;
  /** Show a workout on Today, or the current one for null. */
  onToday: (queueId: string | null) => void;
  onSwap: (entry: Entry) => void;
};
/** Everything you can do to today's workout and the queue. */
export function useWorkoutActions({ notebook, timer, ask, onToday, onSwap }: Options) {
  const { latest, commit, commitWithUndo } = notebook;
  /** Any edit marks the workout as started, unless `start` is false. */
  const update = (change: (draft: Session, state: AppState) => Session, start = true) =>
    commit(s => {
      if (!s.draft) return s;
      const startedAt = start ? (s.draft.startedAt ?? new Date().toISOString()) : s.draft.startedAt;
      return { ...s, draft: change({ ...s.draft, startedAt }, s) };
    });
  const updateEntry = (id: string, change: (entry: Entry) => Entry) =>
    update(d => ({ ...d, entries: d.entries.map(e => (e.id === id ? change(e) : e)) }));
  const askIf = (needed: boolean, question: Parameters<Ask>[0]) => (needed ? ask(question) : question.run());
  const hasDone = (entry: Entry) => entry.sets.some(s => s.completed);

  return {
    update,
    changeSet: (entry: Entry, setId: string, change: Partial<WorkoutSet>) => {
      const edited = 'weight' in change ? { ...change, weightEdited: true } : change;
      updateEntry(entry.id, e => ({ ...e, sets: e.sets.map(s => (s.id === setId ? { ...s, ...edited } : s)) }));
    },
    toggleSet: (entry: Entry, set: WorkoutSet) => {
      if (!set.completed && (set.weight === null || set.reps === null)) {
        toast.error('Enter a weight and reps first. Use 0 lbs for unweighted sets.');
        return;
      }
      updateEntry(entry.id, e => toggleCompletedSet(e, set.id));
      const { autoTimer, restSeconds } = latest().settings;
      if (!set.completed && autoTimer) timer.start(restSeconds);
    },
    changeSetCount: (entry: Entry, count: number) => {
      const removed = entry.sets.slice(count).filter(s => s.completed).length;
      askIf(!!removed, {
        title: 'Remove completed sets?',
        description: `Changing to ${count} sets will remove ${removed} completed ${removed === 1 ? 'set' : 'sets'} from this exercise.`,
        action: `Use ${count} sets`,
        danger: true,
        run: () => updateEntry(entry.id, e => resizeSets(e, count)),
      });
    },
    removeEntry: (entry: Entry) =>
      askIf(hasDone(entry), {
        title: 'Remove this exercise?',
        description: 'Its completed sets will be removed from this unfinished workout.',
        action: 'Remove exercise',
        danger: true,
        run: () => {
          update(d => ({ ...d, entries: d.entries.filter(e => e.id !== entry.id) }));
          toast(`${entry.name} removed`);
        },
      }),
    swapEntry: (entry: Entry) =>
      askIf(hasDone(entry), {
        title: 'Swap this exercise?',
        description: 'Its current sets will be replaced with the new exercise’s suggestions.',
        action: 'Choose replacement',
        run: () => onSwap(entry),
      }),
    /** Add an exercise to today, or put it in place of `swapId`. */
    pickExercise: (id: string | null, name: string, swapId?: string) =>
      commit(s => {
        const found = id ? { state: s, id } : addExercise(s, name),
          { draft } = found.state;
        if (!draft) return found.state;
        // A swap keeps the number of sets you had planned.
        const planned = draft.entries.find(e => e.id === swapId)?.sets.length,
          entry = makeEntry(found.state, found.id, draft.templateId, planned);
        const entries = swapId ? draft.entries.map(e => (e.id === swapId ? entry : e)) : [...draft.entries, entry];
        return {
          ...found.state,
          draft: { ...draft, startedAt: draft.startedAt ?? new Date().toISOString(), entries },
        };
      }),
    finish: () => {
      const draft = latest().draft!;
      if (!attempt(() => finishWorkout(latest()))) return;
      const total = draft.entries.reduce((n, e) => n + e.sets.length, 0),
        done = setCount(draft),
        rest = draft.kind === 'rest';
      ask({
        title: rest ? 'Complete rest day?' : 'Finish workout?',
        description:
          draft.kind === 'strength'
            ? `${done} of ${total} sets completed. ${done < total ? 'Unchecked sets will be marked as skipped. ' : ''}Your next workout will open automatically.`
            : 'This session will be saved in History and the queue will advance.',
        action: rest ? 'Complete rest day' : 'Save workout',
        run: () => {
          const now = latest().draft;
          if (now?.id !== draft.id) return;
          const stale = 'This workout has changed. Undo is no longer available.';
          commitWithUndo(s => finishWorkout(s), `${now.name} saved`, stale);
          timer.clearDone();
          onToday(null);
        },
      });
    },
    saveRoutine: () =>
      ask({
        title: 'Save this routine?',
        description:
          'This exercise order and set count will be used for future sessions of this workout and its plan day. Existing history will stay unchanged.',
        action: 'Save routine',
        run: () => {
          commit(saveDraftRoutine);
          toast.success('Routine updated');
        },
      }),
    reset: () =>
      ask({
        title: 'Reset this workout?',
        description: 'Clears today’s entries and reloads the suggested sets. Your history and queue won’t change.',
        action: 'Reset workout',
        danger: true,
        run: () =>
          commit(s => {
            const item = s.queue.find(q => q.id === s.draft!.queueId)!;
            return stopTimer({ ...s, draft: makeDraft(s, item) });
          }),
      }),
    extraRest: () =>
      ask({
        title: 'Take an extra rest day?',
        description: 'Your queue stays in the same order, and any unfinished workout stays saved.',
        action: 'Log rest day',
        run: () => {
          if (takeExtraRest(latest()) === latest()) toast('Today’s extra rest is already logged.');
          else commitWithUndo(takeExtraRest, 'Rest logged. Your queue is unchanged.');
        },
      }),

    choose: (queueId: string) => {
      const draft = latest().draft;
      if (queueId === draft?.queueId) return onToday(null);
      askIf(!!draft?.startedAt, {
        title: 'Switch today’s workout?',
        description:
          'Your unfinished workout will be discarded. Completed workouts stay in History, and the skipped workout stays in the queue.',
        action: 'Switch workout',
        danger: true,
        run: () => {
          commit(s => chooseWorkout(s, queueId));
          timer.clearDone();
          onToday(null);
        },
      });
    },
    reorderQueue: (items: QueueItem[]) => attempt(() => void commit(s => applyCycleEdits(s, items))),
    removeFromQueue: (queueId: string) => {
      const draft = latest().draft;
      askIf(!!draft?.startedAt && draft.queueId === queueId, {
        title: 'Remove your active workout?',
        description:
          'This will discard the unfinished session. Your saved workout and completed history remain available.',
        action: 'Remove from cycle',
        danger: true,
        run: () => {
          const { queue, templates } = latest(),
            item = queue.find(q => q.id === queueId);
          if (!item) return;
          const { name } = templates.find(t => t.id === item.templateId)!;
          const stale = 'The queue has changed. Use Add workout to add it back.';
          commitWithUndo(s => removeQueueWorkout(s, queueId), `${name} removed from this cycle`, stale);
          timer.clearDone();
        },
      });
    },
    repeatInQueue: (queueId: string) =>
      attempt(() => {
        commit(s => {
          const at = s.queue.findIndex(q => q.id === queueId);
          return at < 0 ? s : appendWorkout(s, s.queue[at].templateId, at);
        });
        toast.success('Workout repeated in this cycle');
      }),
    addToQueue: (templateId: string) =>
      !!attempt(() => {
        commit(s => appendWorkout(s, templateId));
        toast.success('Workout added to this cycle');
        return true;
      }),
    createWorkout: (name: string, exercises: string[], quiet = false) =>
      attempt(() => {
        commit(s => createWorkoutTemplate(s, name, exercises));
        if (!quiet) toast.success('Workout saved. Your queue is unchanged.');
        return latest().templates.at(-1)!.id;
      }),
    createExercise: (name: string) =>
      attempt(() => {
        let id = '';
        commit(s => {
          const added = addExercise(s, name);
          id = added.id;
          return added.state;
        });
        return id;
      }),
  };
}
export type WorkoutActions = ReturnType<typeof useWorkoutActions>;
