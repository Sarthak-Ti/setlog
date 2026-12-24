import { useEffect, useState } from 'react';
import { Cloud, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { currentSync, keepVersion } from '@/lib/storage';
import { downloadBackup } from '@/lib/download';
import { supabase } from '@/lib/cloud';
import type { AppState } from '@/lib/workouts';
import { dayDate } from '@/lib/format';
import { useAccount } from '@/hooks/use-account';
import { useSyncStatus } from '@/hooks/use-sync-status';
const backup = (state: AppState, suffix: string) => downloadBackup(state, `${suffix}-${Date.now()}`);
export default function CloudPanel({ state }: { state: AppState }) {
  const account = useAccount(),
    status = useSyncStatus();
  const [error, setError] = useState('');
  const resolve = async (choice: 'device' | 'cloud') => {
    setError('');
    try {
      const replaced = choice === 'cloud' ? state : status!.conflict!.state;
      backup(replaced, choice === 'cloud' ? 'device-before-merge' : 'cloud-before-merge');
      await keepVersion(
        replaced,
        choice === 'cloud' ? 'Before using the cloud version' : 'The cloud version you replaced',
      );
      await currentSync()?.resolve(choice);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section className="rounded-2xl bg-[var(--field)] p-4">
      <div className="flex items-start gap-3">
        <Cloud size={21} className="text-primary mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{account.email ? 'Cloud sync' : 'Saved on this device'}</h3>
          <p className="hint break-words">
            {account.email ?? (supabase ? 'Sign in to sync your workouts across devices.' : 'Cloud sync isn’t set up.')}
          </p>
          {(account.userId || status?.phase === 'error') && (
            <p role="status" className="text-[15px] mt-2">
              {status?.message}
            </p>
          )}
          {status?.lastSyncAt && (
            <p className="hint">
              Last synced{' '}
              {new Date(status.lastSyncAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          )}
        </div>
      </div>
      {status?.phase === 'conflict' && (
        <div className="mt-4 grid gap-2">
          <p className="text-[15px] mb-1">
            This notebook was changed on two devices. Choose which version to keep. The other one downloads as a backup
            first.
          </p>
          <Button onClick={() => void resolve('cloud')}>Use cloud version</Button>
          <Button variant="outline" className="!bg-popover" onClick={() => void resolve('device')}>
            Use this device’s version
          </Button>
          <Button variant="ghost" size="sm" onClick={() => backup(state, 'device-copy')}>
            Download this device’s copy
          </Button>
          <Button variant="ghost" size="sm" onClick={() => backup(status.conflict!.state, 'cloud-copy')}>
            Download cloud copy
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[15px] text-destructive mt-3">
          {error}
        </p>
      )}
      {account.userId ? (
        <div className="flex flex-wrap gap-2 mt-4">
          <Button size="sm" disabled={status?.phase === 'syncing'} onClick={() => void currentSync()?.sync()}>
            <RefreshCw size={16} />
            Sync now
          </Button>
          {status?.phase === 'error' && (
            <Button size="sm" variant="outline" className="!bg-popover" onClick={account.onAccount}>
              Sign in again
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const { error } = await supabase!.auth.signOut({ scope: 'local' });
              if (error) setError(error.message);
            }}
          >
            Sign out
          </Button>
        </div>
      ) : (
        supabase && (
          <Button className="w-full mt-4" onClick={account.onAccount}>
            Sign in
          </Button>
        )
      )}
    </section>
  );
}
export function DailySummary() {
  const { userId } = useAccount();
  const [summary, setSummary] = useState<any>(null);
  useEffect(() => {
    if (!userId || !supabase) return;
    let alive = true;
    supabase
      .from('daily_workout_summaries')
      .select('day,workouts,strength_sets,volume_lbs,cardio_minutes,generated_at')
      .eq('user_id', userId)
      .order('day', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (alive) setSummary(data);
      });
    return () => {
      alive = false;
    };
  }, [userId]);
  if (!summary) return null;
  return (
    <section className="card card-pad">
      <h2 className="font-semibold">{dayDate(`${summary.day}T12:00:00`)}</h2>
      <p className="hint mt-1">
        {summary.workouts} workouts · {summary.strength_sets} sets · {Number(summary.volume_lbs).toLocaleString()} lbs ·{' '}
        {Number(summary.cardio_minutes).toLocaleString()} cardio min
      </p>
    </section>
  );
}
