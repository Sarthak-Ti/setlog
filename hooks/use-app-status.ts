import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { registerOffline } from '@/lib/pwa';

const todayText = () => new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
/** What the app knows about its surroundings: connection, installation, updates and today's date. */
export function useAppStatus(settled: () => Promise<unknown>) {
  const [online, setOnline] = useState(navigator.onLine),
    [offlineReady, setOfflineReady] = useState(false),
    [persistent, setPersistent] = useState(false),
    [installPrompt, setInstallPrompt] = useState<any>(null),
    [date, setDate] = useState(todayText);
  useEffect(() => {
    const connection = () => setOnline(navigator.onLine),
      newDay = () => setDate(todayText()),
      canInstall = (e: Event) => {
        e.preventDefault();
        setInstallPrompt(e);
      };
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    window.addEventListener('beforeinstallprompt', canInstall);
    document.addEventListener('visibilitychange', newDay);
    const tick = setInterval(newDay, 60000);
    navigator.storage
      ?.persisted?.()
      .then(setPersistent)
      .catch(() => {});
    const stopOffline = registerOffline(
      () => setOfflineReady(true),
      apply =>
        toast('A new version of Setlog is ready.', {
          id: 'setlog-update',
          duration: Infinity,
          action: { label: 'Update', onClick: () => void settled().then(apply) },
        }),
    );
    return () => {
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
      window.removeEventListener('beforeinstallprompt', canInstall);
      document.removeEventListener('visibilitychange', newDay);
      clearInterval(tick);
      stopOffline();
    };
  }, [settled]);
  return {
    online,
    date,
    offlineReady,
    persistent,
    canInstall: !!installPrompt,
    install: async () => {
      await installPrompt.prompt();
      setInstallPrompt(null);
    },
    persist: async () => {
      const ok = await navigator.storage?.persist?.();
      setPersistent(!!ok);
      toast(ok ? 'Your data is protected' : 'Your browser said no for now. Keep exporting backups.');
    },
  };
}
