import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { earlierVersions } from '@/lib/storage';

type Props = { message: string; onBackup: () => void; onVersions: () => void };
/** Shown instead of the app when the saved notebook can't be opened. */
export default function NotebookProblem({ message, onBackup, onVersions }: Props) {
  const [versions, setVersions] = useState(0);
  useEffect(() => {
    earlierVersions()
      ?.list()
      .then(
        found => setVersions(found.length),
        () => {},
      );
  }, []);
  return (
    <>
      <h2>Your notebook needs attention</h2>
      <p>
        {message} Try reloading first. If that doesn’t help,{' '}
        {versions ? 'go back to an earlier version or restore a backup file.' : 'restore a backup file.'}
      </p>
      <div className="grid gap-3 mt-6 max-w-[280px] mx-auto">
        <Button onClick={() => location.reload()}>Reload</Button>
        {versions > 0 && (
          <Button variant="outline" onClick={onVersions}>
            Use an earlier version
          </Button>
        )}
        <Button variant="outline" onClick={onBackup}>
          Restore backup
        </Button>
      </div>
    </>
  );
}
