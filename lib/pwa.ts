/**
 * Registers the offline worker. `onUpdate` receives a function that switches to
 * the new version; until it runs, the page keeps using the files it opened with.
 */
export function registerOffline(onReady: () => void, onUpdate: (apply: () => void) => void): () => void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return () => {};
  let stopped = false,
    applying = false,
    checked = Date.now(),
    registration: ServiceWorkerRegistration | undefined;
  const sw = navigator.serviceWorker,
    updating = !!sw.controller;
  const offer = (worker: ServiceWorker) => {
    if (!stopped && sw.controller)
      onUpdate(() => {
        applying = true;
        worker.postMessage('setlog-activate');
      });
  };
  const changed = () => {
    if (applying) location.reload();
    else if (updating && !stopped) onUpdate(() => location.reload());
  };
  // An installed app can stay open for days, so look again when it is reopened.
  const reopened = () => {
    if (document.visibilityState === 'visible' && Date.now() - checked > 15 * 60000) {
      checked = Date.now();
      registration?.update().catch(() => {});
    }
  };
  sw.register(import.meta.env.BASE_URL + 'sw.js', { scope: import.meta.env.BASE_URL })
    .then(r => {
      if (stopped) return;
      registration = r;
      if (r.waiting) offer(r.waiting);
      r.addEventListener('updatefound', () => {
        const worker = r.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') offer(worker);
        });
      });
      return sw.ready.then(() => {
        if (!stopped) onReady();
      });
    })
    .catch(() => {});
  sw.addEventListener('controllerchange', changed);
  document.addEventListener('visibilitychange', reopened);
  return () => {
    stopped = true;
    sw.removeEventListener('controllerchange', changed);
    document.removeEventListener('visibilitychange', reopened);
  };
}
