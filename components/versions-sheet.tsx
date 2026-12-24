import { useEffect, useState } from 'react';
import { CalendarDays, ChevronRight, Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { downloadBackup } from '@/lib/download';
import { dayDate, shortDate } from '@/lib/format';
import { earlierVersions } from '@/lib/storage';
import { compareVersions, type VersionInfo } from '@/lib/versions';
import { errorText, type AppState, type Session } from '@/lib/workouts';
import { Sheet } from './kit';

const count = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
const titleOf = (v: VersionInfo) => (v.day ? `Start of ${dayDate(`${v.day}T12:00:00`)}` : v.note!);
const savedAt = (v: VersionInfo) =>
  new Date(v.savedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const detailOf = (v: VersionInfo) =>
  [
    !v.day && savedAt(v),
    count(v.workouts, 'workout'),
    v.day && v.last && `last was ${v.last.name}, ${shortDate(v.last.completedAt)}`,
  ]
    .filter(Boolean)
    .join(' · ');

type Props = {
  /** The notebook in use, or null when it can't be opened. */
  state: AppState | null;
  onClose: () => void;
  onRestore: (version: AppState) => void;
};
/** Copies of the notebook kept on this device, and what going back to one would change. */
export default function VersionsSheet({ state, onClose, onRestore }: Props) {
  const [versions, setVersions] = useState<VersionInfo[] | null>(null),
    [picked, setPicked] = useState<{ info: VersionInfo; state: AppState } | null>(null),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const list = earlierVersions()?.list() ?? Promise.resolve([]);
    list.then(
      found => active && setVersions(found),
      () => active && setError('Earlier versions can’t be read in this browser.'),
    );
    return () => {
      active = false;
    };
  }, []);
  const pick = async (info: VersionInfo) => {
    try {
      setError('');
      setPicked({ info, state: await earlierVersions()!.read(info.id) });
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <>
      <Sheet
        tall
        title="Earlier versions"
        description="Setlog keeps a copy from each day you use it, for the last 30, and one before any big change. They stay on this device."
        onClose={onClose}
      >
        {error && (
          <p role="alert" className="text-[15px] text-destructive mb-3">
            {error}
          </p>
        )}
        {versions?.length === 0 && (
          <p className="empty hint">Nothing here yet. The first copy is made once you’ve logged a workout.</p>
        )}
        {!!versions?.length && (
          <div className="choices">
            {versions.map(v => (
              <button key={v.id} type="button" className="choice" onClick={() => void pick(v)}>
                <span className="choice-icon">{v.day ? <CalendarDays size={20} /> : <ShieldCheck size={20} />}</span>
                <span className="flex-1 min-w-0">
                  {titleOf(v)}
                  <span className="hint block">{detailOf(v)}</span>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        )}
      </Sheet>
      {picked && (
        <VersionSheet
          title={titleOf(picked.info)}
          detail={detailOf(picked.info)}
          version={picked.state}
          state={state}
          onClose={() => setPicked(null)}
          onRestore={() => onRestore(picked.state)}
        />
      )}
    </>
  );
}

type VersionProps = {
  title: string;
  detail: string;
  version: AppState;
  state: AppState | null;
  onClose: () => void;
  onRestore: () => void;
};
function VersionSheet({ title, detail, version, state, onClose, onRestore }: VersionProps) {
  const changes = state && compareVersions(state, version);
  return (
    <Sheet
      title={title}
      description={detail}
      onClose={onClose}
      footer={
        <div className="grid gap-2 w-full">
          <Button onClick={onRestore}>
            <RotateCcw size={18} />
            Restore this version
          </Button>
          <Button
            variant="outline"
            onClick={() => downloadBackup(version, `earlier-version-${new Date().toISOString().slice(0, 10)}`)}
          >
            <Download size={18} />
            Download a copy
          </Button>
        </div>
      }
    >
      <div className="grid gap-5">
        {changes && <SessionList title="This removes" sessions={changes.removed} />}
        {changes && <SessionList title="This brings back" sessions={changes.returned} />}
        <p className="hint">
          {changes && !changes.removed.length && !changes.returned.length && 'Your logged sessions are the same ones. '}
          {state
            ? 'Any edits made since then, including to your queue, plans, exercises and settings, also go back. What you have now is kept here first.'
            : 'The notebook that won’t open is set aside, not erased.'}
        </p>
      </div>
    </Sheet>
  );
}
function SessionList({ title, sessions }: { title: string; sessions: Session[] }) {
  const shown = sessions.slice(0, 5);
  if (!sessions.length) return null;
  return (
    <section>
      <h3 className="section-title">
        {title} {count(sessions.length, 'session')}
      </h3>
      <ul className="grid gap-1">
        {shown.map(s => (
          <li key={s.id} className="flex justify-between gap-3">
            <span className="min-w-0 break-words">{s.name}</span>
            <span className="hint shrink-0">{dayDate(s.completedAt!)}</span>
          </li>
        ))}
      </ul>
      {sessions.length > shown.length && <p className="hint mt-1">and {sessions.length - shown.length} more</p>}
    </section>
  );
}
