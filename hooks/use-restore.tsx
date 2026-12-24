import { useRef } from 'react';
import { toast } from 'sonner';
import type { Ask } from '@/components/confirm-dialog';
import { downloadBackup } from '@/lib/download';
import { keepVersion } from '@/lib/storage';
import { activeExercises, parseBackup, type AppState } from '@/lib/workouts';
import type { Notebook } from './use-notebook';
import { stopTimer } from './use-rest-timer';

const MAX_MB = 10;
/** Swapping the whole notebook for a backup file or an earlier version. */
export function useRestore(notebook: Notebook, ask: Ask, onRestored: () => void) {
  const { state, latest, commitWithUndo, replace } = notebook,
    input = useRef<HTMLInputElement>(null);
  /** `replace` also works when the saved notebook can't be opened; then there is nothing to undo to. */
  const replaceWith = async (next: AppState, message: string) => {
    try {
      await replace(next);
      toast.success(message);
    } catch {
      toast.error('That could not be saved on this device. Nothing was changed.');
    }
    onRestored();
  };
  const readFile = async (file: File) => {
    let incoming: AppState;
    try {
      if (file.size > MAX_MB * 1024 * 1024) throw new Error('Too large');
      incoming = parseBackup(await file.text());
    } catch {
      toast.error(`Could not import this file. Choose a valid Setlog JSON backup (version 1, up to ${MAX_MB} MB).`);
      return;
    }
    const size = `${incoming.history.length} saved sessions and ${activeExercises(incoming).length} exercises`;
    ask({
      title: 'Restore this backup?',
      description: `Replace this device’s notebook with ${size}? ${state ? 'A backup of your current data will download first.' : 'The notebook that won’t open is set aside, not erased.'}`,
      action: state ? 'Back up & restore' : 'Restore backup',
      run: () => {
        const before = latest();
        if (before) {
          downloadBackup(before);
          void keepVersion(before, 'Before restoring a backup');
        }
        void replaceWith(incoming, 'Backup restored');
      },
    });
  };
  return {
    chooseFile: () => input.current?.click(),
    fileInput: (
      <input
        type="file"
        accept=".json,application/json"
        hidden
        ref={input}
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) void readFile(file);
          e.target.value = '';
        }}
      />
    ),
    restoreVersion: (version: AppState) => {
      const before = latest(),
        next = stopTimer(version);
      if (!before) return void replaceWith(next, 'Earlier version restored');
      void keepVersion(before, 'Before going back to an earlier version');
      commitWithUndo(() => next, 'Earlier version restored');
      onRestored();
    },
  };
}
