import { toast } from 'sonner';
import type { Ask } from '@/components/confirm-dialog';
import { downloadBackup } from '@/lib/download';
import { prettyDate } from '@/lib/format';
import { keepVersion } from '@/lib/storage';
import {
  canonicalExerciseId,
  deleteExercise,
  deleteSession,
  mergeExercises,
  renameExercise,
  setPerHand,
  type Session,
} from '@/lib/workouts';
import type { Notebook } from './use-notebook';
import { attempt } from './use-workout-actions';

/** Changes to saved exercises and logged sessions. */
export function useLibraryActions({ latest, commit, commitWithUndo }: Notebook, ask: Ask) {
  const nameOf = (id: string) => latest().library.find(e => e.id === id)!.name;
  return {
    /** Errors go to the form that asked, which shows them beside the name. */
    rename: (id: string, name: string) => {
      commit(s => renameExercise(s, id, name));
      toast.success('Exercise renamed');
    },
    remove: (id: string) =>
      ask({
        title: `Delete ${nameOf(id)}?`,
        description: 'It will be removed from your exercise library. Nothing has been logged for it.',
        action: 'Delete exercise',
        danger: true,
        run: () => attempt(() => void commitWithUndo(s => deleteExercise(s, id), `${nameOf(id)} deleted`)),
      }),
    merge: (source: string, target: string) =>
      ask({
        title: 'Merge these exercises?',
        description: `${nameOf(source)} will join ${nameOf(target)}. Logged sets stay as they are. A backup will download first.`,
        action: 'Back up & merge',
        run: () =>
          attempt(() => {
            const before = latest();
            downloadBackup(before);
            void keepVersion(before, 'Before merging exercises');
            commit(s => mergeExercises(s, source, target));
            toast.success('Exercise histories combined');
          }),
      }),
    /** Weight settings belong to the exercise, so they change the library, today's card and history. */
    changePerHand: (exerciseId: string, perHand: boolean) => {
      const state = latest(),
        id = canonicalExerciseId(state, exerciseId);
      if (state.library.find(e => e.id === id)?.perHand === perHand) return;
      // The switch undoes itself, unless past sessions were labelled both ways.
      const mixed = state.history.some(h =>
        h.entries.some(e => canonicalExerciseId(state, e.exerciseId) === id && e.perHand === perHand),
      );
      if (mixed)
        commitWithUndo(s => setPerHand(s, id, perHand), `Weights now read as ${perHand ? 'per hand' : 'total'}`);
      else commit(s => setPerHand(s, id, perHand));
    },
    changeStep: (exerciseId: string, step: number) =>
      commit(s => {
        const id = canonicalExerciseId(s, exerciseId);
        return {
          ...s,
          library: s.library.map(e => (e.id === id ? { ...e, step } : e)),
          draft: s.draft && {
            ...s.draft,
            entries: s.draft.entries.map(e => (e.exerciseId === exerciseId ? { ...e, step } : e)),
          },
        };
      }),
    deleteSession: (session: Session, onDone: () => void) => {
      const extra = latest().history.some(h => h.afterWorkoutId === session.id);
      ask({
        title: `Delete ${session.name}?`,
        description: `This removes the ${prettyDate(session.completedAt!)} session${extra ? ' and the cardio saved with it' : ''} from your history and charts. Your queue will not change.`,
        action: 'Delete',
        danger: true,
        run: () => {
          attempt(() => void commitWithUndo(s => deleteSession(s, session.id), `${session.name} deleted`));
          onDone();
        },
      });
    },
  };
}
