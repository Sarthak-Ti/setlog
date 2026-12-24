import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { currentSync, loadState, storageScope } from '@/lib/storage';
import type { AppState } from '@/lib/workouts';

type Change = (state: AppState) => AppState;
/**
 * The open notebook. `commit` shows a change at once and saves it in the background; changes
 * from other tabs and from the cloud arrive here too.
 */
export function useNotebook() {
  const [state, setState] = useState<AppState | null>(null),
    [loadError, setLoadError] = useState(''),
    [saveStatus, setSaveStatus] = useState('Saved on this device'),
    [saveError, setSaveError] = useState(false);
  /** The newest state, which can be ahead of the last render. */
  const current = useRef<AppState | null>(null),
    notebook = useRef(currentSync()),
    saving = useRef(Promise.resolve()),
    queued = useRef<{ next: AppState; previous: AppState; done: Promise<void> } | null>(null),
    channel = useRef<BroadcastChannel | null>(null);
  const latest = useCallback(() => current.current!, []);
  const show = useCallback((next: AppState, status?: string) => {
    current.current = next;
    setState(next);
    if (status) setSaveStatus(status);
  }, []);

  const commit = useCallback(
    (change: Change) => {
      if (!current.current || !notebook.current) return;
      const previous = current.current,
        next = change(previous);
      show(next, 'Saving…');
      setSaveError(false);
      // Keep pending writes bound to this mounted account, even after sign-out.
      // While one save is being written, later edits join a single following save.
      if (queued.current) {
        queued.current.next = next;
        return queued.current.done;
      }
      const job = { next, previous } as { next: AppState; previous: AppState; done: Promise<void> };
      job.done = saving.current
        .catch(() => {})
        .then(() => {
          queued.current = null;
          return notebook.current!.save(job.next, job.previous);
        })
        .then(saved => {
          channel.current?.postMessage(saved);
          if (current.current !== job.next) return;
          show(saved, 'Saved on this device');
          setSaveError(false);
        });
      queued.current = job;
      saving.current = job.done.catch(() => {
        if (current.current !== job.next) return;
        setSaveStatus('Could not save');
        setSaveError(true);
      });
      return job.done;
    },
    [show],
  );
  /** Apply a change that can be undone until something else changes. */
  const commitWithUndo = useCallback(
    (change: Change, message: string, stale = 'Something else has changed since. Undo is no longer available.') => {
      const before = current.current!,
        done = commit(change),
        after = current.current;
      const undo = () => {
        if (current.current !== after) {
          toast(stale);
          return;
        }
        commit(() => before);
        toast('Restored');
      };
      toast.success(message, { duration: 8000, action: { label: 'Undo', onClick: undo } });
      return done;
    },
    [commit],
  );
  /** Swap in a whole notebook, even when the saved one can't be opened. */
  const replace = useCallback(
    async (next: AppState) => {
      if (current.current) return commit(() => next);
      await notebook.current!.replace(next);
      show(next, 'Saved on this device');
      setLoadError('');
    },
    [commit, show],
  );
  const settled = useCallback(() => saving.current, []);

  useEffect(() => {
    let active = true;
    loadState()
      .then(loaded => {
        if (active) show(loaded.state);
      })
      .catch(() => {
        if (active) setLoadError('Your saved notebook could not be opened. Nothing has been overwritten.');
      });
    try {
      const tabs = new BroadcastChannel('setlog-sync:' + storageScope());
      channel.current = tabs;
      tabs.onmessage = e => show(e.data, 'Updated from another tab');
    } catch {}
    const fromCloud = (event: Event) => {
      const next = (event as CustomEvent<AppState>).detail;
      show(next, 'Saved on this device');
      channel.current?.postMessage(next);
    };
    window.addEventListener('setlog-cloud-state', fromCloud);
    return () => {
      active = false;
      window.removeEventListener('setlog-cloud-state', fromCloud);
      channel.current?.close();
      channel.current = null;
    };
  }, [show]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saveError || saveStatus === 'Saving…') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saveStatus, saveError]);

  return { state, latest, commit, commitWithUndo, replace, settled, loadError, saveStatus, saveError };
}
export type Notebook = ReturnType<typeof useNotebook>;
