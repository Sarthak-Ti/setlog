import { useEffect, useState } from 'react';
import { currentSync } from '@/lib/storage';

export function useSyncStatus() {
  const [status, setStatus] = useState(currentSync()?.status);
  useEffect(() => {
    const update = () => setStatus(currentSync() ? { ...currentSync()!.status } : undefined);
    update();
    window.addEventListener('setlog-sync-status', update);
    return () => window.removeEventListener('setlog-sync-status', update);
  }, []);
  return status;
}
