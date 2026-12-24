import { parseState, type AppState } from './workouts';
import { NotebookSync, type LocalRecord, type LocalStore } from './notebook-sync';
import { cloudStore, supabase } from './cloud';
import { browserVersionStore, Versions } from './versions';
let database: Promise<IDBDatabase> | null = null;
let account = 'device';
let fallback = false;
let engine: NotebookSync | null = null;
let versions: Versions | null = null;
let lockChain: Promise<unknown> = Promise.resolve();
export function currentSync() {
  return engine;
}
function openDB() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('setlog-v2', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('notebooks');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Close other Setlog tabs and reload.'));
    });
  return database;
}
type Stamped = LocalRecord & { stamp?: string };
function storeFor(key: string, history: Versions): LocalStore {
  const fallbackKey = 'setlog-v2:' + key;
  // Validating the whole notebook on every edit is slow. Each write carries a stamp,
  // so a record this tab wrote itself can be reused; any other record is checked.
  let own: { stamp: string; record: LocalRecord } | null = null;
  // Every change, from here or from the cloud, passes through `write` right after a `read`.
  let current: LocalRecord | null = null;
  return {
    async read() {
      current = null;
      let raw: LocalRecord | null = null;
      try {
        const db = await openDB();
        raw = await new Promise((resolve, reject) => {
          const req = db.transaction('notebooks').objectStore('notebooks').get(key);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => reject(req.error);
        });
      } catch {
        fallback = true;
      }
      let alt: string | null = null;
      try {
        alt = localStorage.getItem(fallbackKey);
      } catch (e) {
        if (fallback) throw e;
      }
      if (alt) raw = JSON.parse(alt);
      if (raw && own && (raw as Stamped).stamp === own.stamp) return (current = { ...own.record });
      if (raw) {
        raw.state = parseState(raw.state);
        if (raw.base) raw.base = parseState(raw.base);
      }
      return (current = raw);
    },
    async write(value) {
      const stamp = crypto.randomUUID(),
        record: Stamped = { ...value, stamp };
      own = null;
      // Failing to keep an earlier version must never stop a workout from being saved.
      if (current && !fallback) await history.beforeChange(current.state, value.state).catch(() => {});
      if (fallback) {
        localStorage.setItem(fallbackKey, JSON.stringify(record));
        own = { stamp, record };
        return;
      }
      const db = await openDB();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('notebooks', 'readwrite');
        tx.objectStore('notebooks').put(record, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      own = { stamp, record };
      try {
        localStorage.removeItem(fallbackKey);
      } catch {}
    },
    async setAside() {
      if (fallback) return;
      const store = (await openDB()).transaction('notebooks', 'readwrite').objectStore('notebooks'),
        request = store.get(key);
      await new Promise<void>((resolve, reject) => {
        request.onsuccess = () => {
          if (request.result) store.put(request.result, key + ':damaged');
          resolve();
        };
        request.onerror = () => reject(request.error);
      });
    },
    async lock<T>(fn: () => Promise<T>): Promise<T> {
      if (navigator.locks) return navigator.locks.request('setlog-notebook:' + key, fn);
      const work = lockChain.catch(() => {}).then(fn);
      lockChain = work;
      return work;
    },
  };
}
export function configureStorage(userId: string | null) {
  engine?.stop();
  account = userId ?? 'device';
  fallback = false;
  versions = new Versions(browserVersionStore(), account);
  engine = new NotebookSync(
    storeFor(account, versions),
    userId && supabase ? cloudStore(userId) : null,
    state => {
      window.dispatchEvent(new CustomEvent('setlog-sync-status'));
      if (state) window.dispatchEvent(new CustomEvent('setlog-cloud-state', { detail: state }));
    },
    () => navigator.onLine,
  );
}
export async function loadState() {
  if (!engine) configureStorage(null);
  return { state: await engine!.load(), fallback };
}
export async function saveState(state: AppState, previous?: AppState) {
  if (!engine) configureStorage(null);
  return engine!.save(state, previous);
}
export const storageScope = () => account;
export const earlierVersions = () => versions;
/** Keep a copy ahead of something risky. */
export async function keepVersion(state: AppState, note: string) {
  await versions?.keep(state, note).catch(() => {});
}
