import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, takeExtraRest, appendWorkout } from '../lib/workouts.ts';
import { mergeNotebooks, SyncConflict } from '../lib/sync-merge.ts';
import {
  NotebookSync,
  type LocalRecord,
  type LocalStore,
  type CloudStore,
  type CloudRecord,
} from '../lib/notebook-sync.ts';
const clone = <T>(v: T): T => structuredClone(v);
function localStore(record: LocalRecord | null = null) {
  let value = clone(record),
    chain: Promise<unknown> = Promise.resolve();
  return {
    read: async () => clone(value),
    write: async (r: LocalRecord) => {
      value = clone(r);
    },
    lock: <T>(f: () => Promise<T>): Promise<T> => {
      const p = chain.then(f);
      chain = p.catch(() => {});
      return p;
    },
  } satisfies LocalStore;
}
function cloudStore(record: CloudRecord | null = null) {
  let value = clone(record);
  return {
    read: async () => clone(value),
    write: async (state: any, revision: number) => {
      if (revision !== (value?.revision ?? 0)) throw Object.assign(new Error('Conflict'), { code: 'PT409' });
      value = { state: clone(state), revision: revision + 1 };
      return clone(value);
    },
  } satisfies CloudStore;
}
const localRecord = (state = initialState()): LocalRecord => ({
  state,
  base: clone(state),
  revision: 1,
  dirty: false,
  lastSyncAt: null,
});
test('independent history additions and settings changes merge without dropping sessions', () => {
  const base = initialState();
  const local = takeExtraRest(base),
    remote = takeExtraRest({ ...base, settings: { ...base.settings, sound: true } });
  const merged = mergeNotebooks(base, local, remote);
  assert.equal(merged.history.length, 2);
  assert.equal(merged.settings.sound, true);
});
test('concurrent edits to the active workout or queue require a choice', () => {
  const base = initialState();
  assert.throws(() => mergeNotebooks(base, appendWorkout(base, 'push-a'), appendWorkout(base, 'pull-a')), SyncConflict);
});
test('new device loads the cloud notebook instead of replacing it with defaults', async () => {
  const state = takeExtraRest(initialState()),
    local = localStore(),
    cloud = cloudStore({ state, revision: 4 });
  const sync = new NotebookSync(local, cloud);
  await sync.load();
  await sync.sync();
  assert.deepEqual((await local.read())!.state, state);
  assert.equal((await cloud.read())!.revision, 4);
  sync.stop();
});
test('offline edits survive restart and upload after reconnection', async () => {
  const record = localRecord(),
    local = localStore(record),
    cloud = cloudStore({ state: record.state, revision: 1 });
  let online = false;
  const first = new NotebookSync(
    local,
    cloud,
    () => {},
    () => online,
  );
  const edited = takeExtraRest(record.state);
  await first.save(edited, record.state);
  await first.sync();
  assert.equal(first.status.phase, 'offline');
  assert.equal((await local.read())!.dirty, true);
  first.stop();
  online = true;
  const next = new NotebookSync(
    local,
    cloud,
    () => {},
    () => online,
  );
  await next.load();
  await next.sync();
  assert.deepEqual((await cloud.read())!.state, edited);
  assert.equal((await local.read())!.dirty, false);
  next.stop();
});
test('network failure preserves local changes and reports unsynced status', async () => {
  const record = localRecord(),
    local = localStore(record);
  const sync = new NotebookSync(local, {
    read: async () => {
      throw Error('Unavailable');
    },
    write: async () => {
      throw Error('Unavailable');
    },
  });
  await sync.save(takeExtraRest(record.state), record.state);
  await sync.sync();
  assert.equal(sync.status.phase, 'error');
  assert.equal((await local.read())!.state.history.length, 1);
  assert.equal((await local.read())!.dirty, true);
  sync.stop();
});
test('edits during an upload remain local and upload on the next pass', async () => {
  const record = localRecord(),
    local = localStore(record),
    cloud = cloudStore({ state: record.state, revision: 1 });
  let release: () => void = () => {},
    started: () => void = () => {};
  const gate = new Promise<void>(r => (release = r)),
    begun = new Promise<void>(r => (started = r));
  let hold = true;
  const remote: CloudStore = {
    read: cloud.read,
    write: async (s, r) => {
      if (hold) {
        started();
        await gate;
      }
      return cloud.write(s, r);
    },
  };
  const sync = new NotebookSync(local, remote);
  const first = takeExtraRest(record.state);
  await sync.save(first, record.state);
  const pending = sync.sync();
  await begun;
  const second = { ...first, settings: { ...first.settings, sound: true } };
  await sync.save(second, first);
  hold = false;
  release();
  await pending;
  assert.equal((await local.read())!.state.settings.sound, true);
  assert.equal((await local.read())!.dirty, true);
  await sync.sync();
  assert.equal((await cloud.read())!.state.settings.sound, true);
  assert.equal((await local.read())!.dirty, false);
  sync.stop();
});
test('conflicts never write over the remote notebook', async () => {
  const record = localRecord(),
    local = localStore(record);
  const remote = appendWorkout(record.state, 'push-b'),
    cloud = cloudStore({ state: remote, revision: 2 });
  const sync = new NotebookSync(local, cloud);
  await sync.save(appendWorkout(record.state, 'leg-b'), record.state);
  await sync.sync();
  assert.equal(sync.status.phase, 'conflict');
  assert.deepEqual((await cloud.read())!.state, remote);
  assert.equal((await local.read())!.dirty, true);
  await sync.resolve('cloud');
  assert.deepEqual((await local.read())!.state, remote);
  sync.stop();
});
test('stale CAS reads retry against the newest cloud revision', async () => {
  const record = localRecord(),
    local = localStore(record);
  let latest: CloudRecord = { state: record.state, revision: 1 },
    raced = false;
  const cloud: CloudStore = {
    read: async () => clone(latest),
    write: async (state, revision) => {
      if (!raced) {
        raced = true;
        latest = { state: { ...latest.state, settings: { ...latest.state.settings, sound: true } }, revision: 2 };
        throw Object.assign(Error('Conflict'), { code: 'PT409' });
      }
      assert.equal(revision, 2);
      latest = { state, revision: 3 };
      return clone(latest);
    },
  };
  const sync = new NotebookSync(local, cloud);
  await sync.save(takeExtraRest(record.state), record.state);
  await sync.sync();
  assert.equal(latest.state.history.length, 1);
  assert.equal(latest.state.settings.sound, true);
  assert.equal(sync.status.phase, 'synced');
  sync.stop();
});

test('stopped account saves retain merged edits without notifying the next account', async () => {
  const record = localRecord(),
    concurrent = { ...record.state, settings: { ...record.state.settings, sound: true } };
  const local = localStore({ ...record, state: concurrent }),
    notifications: unknown[] = [];
  const sync = new NotebookSync(local, null, state => notifications.push(state));
  let release: () => void = () => {};
  const gate = new Promise<void>(resolve => (release = resolve));
  const held = local.lock(() => gate);
  const edited = takeExtraRest(record.state),
    pending = sync.save(edited, record.state);
  sync.stop();
  release();
  await held;
  await pending;
  const saved = (await local.read())!;
  assert.equal(saved.state.history.length, 1);
  assert.equal(saved.state.settings.sound, true);
  assert.equal(saved.dirty, true);
  assert.deepEqual(notifications, []);
});

test('signing out during conflict resolution cannot apply old account state', async () => {
  const record = localRecord(),
    local = localStore(record),
    remote = appendWorkout(record.state, 'push-b');
  let release: () => void = () => {},
    hold = false;
  const gate = new Promise<void>(resolve => (release = resolve)),
    cloud = cloudStore({ state: remote, revision: 2 });
  const notifications: unknown[] = [];
  const sync = new NotebookSync(
    local,
    {
      ...cloud,
      read: async () => {
        if (hold) await gate;
        return cloud.read();
      },
    },
    state => notifications.push(state),
  );
  await sync.save(appendWorkout(record.state, 'leg-b'), record.state);
  await sync.sync();
  assert.equal(sync.status.phase, 'conflict');
  const before = await local.read();
  notifications.length = 0;
  hold = true;
  const resolving = sync.resolve('cloud');
  sync.stop();
  release();
  await resolving;
  assert.deepEqual(await local.read(), before);
  assert.deepEqual(notifications, []);
});
