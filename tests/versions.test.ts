import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { compareVersions, Versions, type VersionInfo, type VersionStore } from '../lib/versions.ts';
import { deleteSession, finishWorkout, initialState, type AppState } from '../lib/workouts.ts';

class Memory implements VersionStore {
  infos = new Map<string, VersionInfo>();
  states = new Map<string, AppState>();
  async list(account: string) {
    return [...this.infos.values()].filter(v => v.account === account);
  }
  async read(id: string) {
    return structuredClone(this.states.get(id) ?? null);
  }
  async change(add: { info: VersionInfo; state: AppState }, drop: string[]) {
    for (const id of drop) (this.infos.delete(id), this.states.delete(id));
    this.infos.set(add.info.id, structuredClone(add.info));
    this.states.set(add.info.id, structuredClone(add.state));
  }
}
/** Copies are ordered by when they were saved, so tests move the clock along. */
function setup(t: TestContext, account = 'me') {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T12:00:00Z') });
  const store = new Memory();
  let day = 1;
  const today = () => `day-${String(day).padStart(3, '0')}`;
  return {
    store,
    versions: new Versions(store, account, today),
    nextDay: () => {
      day++;
      t.mock.timers.tick(864e5);
    },
    later: () => t.mock.timers.tick(60_000),
    today,
  };
}
const log = (state: AppState): AppState => {
  const draft = structuredClone(state.draft!);
  draft.entries.forEach(e => e.sets.forEach(s => Object.assign(s, { weight: 50, completed: true })));
  draft.cardio.duration = 20;
  return finishWorkout({ ...state, draft });
};
const rename = (state: AppState, name: string): AppState => ({
  ...state,
  library: state.library.map((e, i) => (i ? e : { ...e, name })),
});

test('the first change of a day keeps what was there before it, once', async t => {
  const { versions, nextDay, later } = setup(t),
    a = log(initialState()),
    b = rename(a, 'B'),
    c = rename(a, 'C'),
    d = rename(a, 'D');
  await versions.beforeChange(a, b);
  later();
  await versions.beforeChange(b, c);
  assert.equal((await versions.list()).length, 1);
  nextDay();
  await versions.beforeChange(c, d);
  const list = await versions.list();
  assert.deepEqual(
    list.map(v => v.day),
    ['day-002', 'day-001'],
  );
  assert.equal((await versions.read(list[0].id)).library[0].name, 'C');
  assert.equal((await versions.read(list[1].id)).library[0].name, a.library[0].name);
  assert.equal(list[0].workouts, 1);
  assert.equal(list[0].last!.name, a.history[0].name);
});

test('a day already covered in another tab, or before a reload, is not copied twice', async t => {
  const { versions, store, today, later } = setup(t),
    a = log(initialState());
  await versions.beforeChange(a, rename(a, 'B'));
  later();
  await new Versions(store, 'me', today).beforeChange(rename(a, 'B'), rename(a, 'C'));
  assert.equal(store.infos.size, 1);
});

test('an unchanged notebook is not copied again, and rest timers do not count as changes', async t => {
  const { versions, nextDay } = setup(t),
    a = log(initialState()),
    ticking = { ...a, timer: { duration: 90, endsAt: 123, pausedRemaining: null } };
  await versions.beforeChange(a, ticking);
  nextDay();
  await versions.beforeChange(ticking, rename(a, 'B'));
  const list = await versions.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].day, 'day-002');
});

test('removing sessions keeps a copy first; an empty notebook is never kept', async t => {
  const { versions, later } = setup(t),
    empty = initialState(),
    one = log(empty),
    two = log(one);
  await versions.beforeChange(empty, one);
  assert.equal((await versions.list()).length, 0);
  await versions.beforeChange(one, two);
  later();
  await versions.beforeChange(two, deleteSession(two, two.history[0].id));
  const [copy] = await versions.list();
  assert.equal(copy.day, null);
  assert.match(copy.note!, /a session was removed/);
  assert.deepEqual((await versions.read(copy.id)).history, two.history);
});

test('30 days and 10 other copies are kept, and other accounts are left alone', async t => {
  const { versions, store, nextDay, later } = setup(t);
  let state = log(initialState());
  const other = new Versions(store, 'someone-else');
  await other.keep(state, 'Theirs');
  for (let i = 0; i < 45; i++) {
    const next = rename(state, `Change ${i}`);
    await versions.beforeChange(state, next);
    later();
    await versions.keep(next, `Note ${i}`);
    state = rename(state, `After ${i}`);
    nextDay();
  }
  const list = await versions.list();
  assert.equal(list.filter(v => v.day).length, 30);
  assert.equal(list.filter(v => !v.day).length, 10);
  assert.equal(list.find(v => !v.day)!.note, 'Note 44');
  assert.equal((await other.list()).length, 1);
  assert.equal(store.states.size, 41, 'the notebooks go when their details do');
});

test('comparing versions names the sessions that would go and come back', () => {
  const one = log(initialState()),
    two = log(one),
    without = deleteSession(two, one.history[0].id);
  assert.deepEqual(compareVersions(two, one), { removed: [two.history[0]], returned: [] });
  assert.deepEqual(
    compareVersions(without, one).returned.map(s => s.id),
    [one.history[0].id],
  );
});

test('a copy that has gone is reported', async t => {
  const { versions } = setup(t);
  await assert.rejects(versions.read('missing'), /no longer saved/);
});
