import { equal } from './sync-merge.ts';
import { parseState, type AppState, type Session } from './workouts.ts';

/**
 * Earlier copies of a notebook, kept on this device only. The first change of each day keeps
 * what was there before it, and so does anything that would remove a logged workout.
 */
export type VersionInfo = {
  id: string;
  account: string;
  savedAt: string;
  /** Local date, set on the copy made by the first change of a day. */
  day: string | null;
  /** Why it was kept, for copies made just before something risky. */
  note: string | null;
  workouts: number;
  last: { name: string; completedAt: string } | null;
};
export interface VersionStore {
  list(account: string): Promise<VersionInfo[]>;
  read(id: string): Promise<AppState | null>;
  /** Add one copy and drop others, all or nothing. */
  change(add: { info: VersionInfo; state: AppState }, drop: string[]): Promise<void>;
}

const DAYS = 30,
  NOTES = 10;
export const localDay = (date = new Date()) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
/** Rest timers change constantly and are not worth a copy. */
const same = (a: AppState, b: AppState) => equal({ ...a, timer: null }, { ...b, timer: null });
const logged = (state: AppState) => state.history.filter(s => s.kind !== 'rest');

export function removedWorkouts(before: AppState, after: AppState): Session[] {
  if (before.history === after.history) return [];
  const kept = new Set(after.history.map(s => s.id));
  return before.history.filter(s => !kept.has(s.id));
}
/** What going back to `earlier` would remove and return. */
export const compareVersions = (now: AppState, earlier: AppState) => ({
  removed: removedWorkouts(now, earlier),
  returned: removedWorkouts(earlier, now),
});

export class Versions {
  private store: VersionStore;
  private account: string;
  private today: () => string;
  /** The day already covered, so ordinary edits cost nothing. */
  private covered = '';
  constructor(store: VersionStore, account: string, today: () => string = localDay) {
    this.store = store;
    this.account = account;
    this.today = today;
  }
  async list() {
    return (await this.store.list(this.account)).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }
  async read(id: string) {
    const state = await this.store.read(id);
    if (!state) throw new Error('This version is no longer saved.');
    return parseState(state);
  }
  /** Called just before `after` replaces `before` in storage. */
  async beforeChange(before: AppState, after: AppState) {
    const today = this.today(),
      lost = removedWorkouts(before, after).length;
    if (this.covered !== today) {
      const known = (await this.list()).some(v => v.day === today);
      // An empty notebook isn't kept, so a new device covers today once its workouts arrive.
      if (known || (await this.add(before, today, null))) this.covered = today;
      if (!known) return;
    }
    if (lost) await this.add(before, null, `Before ${lost === 1 ? 'a session was' : `${lost} sessions were`} removed`);
  }
  /** Keep a copy now, ahead of something risky. */
  async keep(state: AppState, note: string) {
    await this.add(state, null, note);
  }
  /** Whether `state` is now among the copies. */
  private async add(state: AppState, day: string | null, note: string | null) {
    if (!state.history.length) return false;
    const saved = await this.list(),
      latest = saved[0] && (await this.store.read(saved[0].id));
    if (latest && same(latest, state)) {
      // Nothing new since the last copy, so that one is also how today started.
      if (day) await this.store.change({ info: { ...saved[0], day }, state: latest }, []);
      return true;
    }
    const last = logged(state)[0];
    const info: VersionInfo = {
      id: crypto.randomUUID(),
      account: this.account,
      savedAt: new Date().toISOString(),
      day,
      note,
      workouts: logged(state).length,
      last: last ? { name: last.name, completedAt: last.completedAt! } : null,
    };
    const drop = [
      ...saved.filter(v => v.day).slice(day ? DAYS - 1 : DAYS),
      ...saved.filter(v => !v.day).slice(day ? NOTES : NOTES - 1),
    ];
    await this.store.change(
      { info, state },
      drop.map(v => v.id),
    );
    return true;
  }
}

/** Kept apart from the notebook's own database, so trouble with one can't reach the other. */
export function browserVersionStore(): VersionStore {
  let database: Promise<IDBDatabase> | null = null;
  const open = () =>
    (database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('setlog-versions', 1);
      request.onupgradeneeded = () => {
        // Details live apart from the notebooks, so listing versions stays quick.
        request.result.createObjectStore('info', { keyPath: 'id' }).createIndex('account', 'account');
        request.result.createObjectStore('state');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => {
      database = null;
      throw error;
    }));
  const result = <T>(request: IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  return {
    async list(account) {
      return result((await open()).transaction('info').objectStore('info').index('account').getAll(account));
    },
    async read(id) {
      return (await result((await open()).transaction('state').objectStore('state').get(id))) ?? null;
    },
    async change({ info, state }, drop) {
      const work = (await open()).transaction(['info', 'state'], 'readwrite'),
        infos = work.objectStore('info'),
        states = work.objectStore('state');
      for (const id of drop) {
        infos.delete(id);
        states.delete(id);
      }
      infos.put(info);
      states.put(state, info.id);
      await new Promise<void>((resolve, reject) => {
        work.oncomplete = () => resolve();
        work.onerror = work.onabort = () => reject(work.error);
      });
    },
  };
}
