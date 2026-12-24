import { type App, expect, FakeCloud, notebook, test, upNext } from './app.ts';

const sync = async (app: App) => {
  await app.openSettings();
  await app.press('Sync now');
  await expect(app.sheet.getByText('Synced to cloud')).toBeVisible();
  await app.closeSheet();
};
const start = () => new FakeCloud(upNext(notebook(), 'push-b'));
const todayIsPushB = (app: App) => expect(app.page.getByRole('heading', { name: 'Push B' })).toBeVisible();
const firstSets = (cloud: FakeCloud) => cloud.notebook!.state.draft!.entries[0].sets.map(s => s.completed);

test('a wrong password is explained, and a new account starts a notebook in the cloud', async ({ open }) => {
  const cloud = new FakeCloud(),
    app = await open(null, { cloud });
  await app.openSettings();
  await app.press('Sign in');
  await app.page.getByLabel('Email').fill(cloud.email);
  await app.page.getByLabel('Password').fill('wrong-password');
  await app.press('Sign in', true);
  await expect(app.page.getByText('Invalid login credentials')).toBeVisible();
  await app.signIn(cloud);
  await expect.poll(() => cloud.notebook?.revision).toBe(1);
});

test('a workout logged on the phone shows up on the laptop', async ({ open }) => {
  const cloud = start(),
    phone = await open(null, { cloud, signIn: true }),
    laptop = await open(null, { cloud, signIn: true, desktop: true }),
    before = cloud.notebook!.state.history.length;
  await todayIsPushB(phone);
  await phone.page.getByRole('checkbox').first().click();
  await phone.press('Finish workout');
  await phone.press('Save workout');
  await expect.poll(() => cloud.notebook!.state.history.length).toBe(before + 1);
  await sync(laptop);
  await laptop.tab('History');
  await expect(laptop.page.locator('.history-row').first()).toContainText('Push B');
  expect((await laptop.saved()).queue).toEqual((await phone.saved()).queue);
});

test('different edits on two devices, one of them offline, are both kept', async ({ open }) => {
  const cloud = start(),
    phone = await open(null, { cloud, signIn: true }),
    laptop = await open(null, { cloud, signIn: true, desktop: true });
  await todayIsPushB(phone);
  await todayIsPushB(laptop);
  await phone.context.setOffline(true);
  await phone.page.getByRole('checkbox').first().click();
  await phone.openSettings();
  await expect(phone.sheet.getByText('Saved here · offline')).toBeVisible();
  await phone.closeSheet();

  await laptop.openExercise('Leg Curl');
  await laptop.press('Manage Leg Curl');
  await laptop.press('Rename');
  await laptop.page.getByLabel('Exercise name').fill('Seated Leg Curl');
  await laptop.press('Save name');
  await expect.poll(() => cloud.notebook!.state.library.some(e => e.name === 'Seated Leg Curl')).toBe(true);

  await phone.context.setOffline(false);
  await sync(phone);
  expect(cloud.notebook!.state.library.some(e => e.name === 'Seated Leg Curl')).toBe(true);
  expect(firstSets(cloud)[0]).toBe(true);
  await sync(laptop);
  await laptop.expectSaved(s => s.draft!.entries[0].sets[0].completed).toBe(true);
});

for (const choice of ['cloud', 'device'] as const)
  test(`the same workout edited twice asks which to keep: ${choice}`, async ({ open }) => {
    const cloud = start(),
      app = await open(null, { cloud, signIn: true });
    await todayIsPushB(app);
    await app.context.setOffline(true);
    await app.page.getByRole('checkbox').first().click();
    cloud.put(s => ({ ...s, draft: { ...s.draft!, notes: 'from the laptop', startedAt: new Date().toISOString() } }));
    await app.context.setOffline(false);
    await app.press('Choose a version');
    const [copy] = await Promise.all([
      app.page.waitForEvent('download'),
      app.press(choice === 'cloud' ? 'Use cloud version' : 'Use this device’s version'),
    ]);
    expect(copy.suggestedFilename(), 'the other copy is downloaded').toContain('before-merge');
    await app.expectSaved(s => s.draft!.notes).toBe(choice === 'cloud' ? 'from the laptop' : '');
    await expect.poll(() => firstSets(cloud)[0]).toBe(choice === 'device');
    await app.press(/^Earlier versions/);
    await expect(
      app.choice(choice === 'cloud' ? 'Before using the cloud' : 'The cloud version you replaced'),
    ).toBeVisible();
  });

test('edits made during a slow upload, and uploads that lose a race, are not lost', async ({ open }) => {
  const cloud = start(),
    app = await open(null, { cloud, signIn: true }),
    box = app.page.getByRole('checkbox');
  await todayIsPushB(app);
  let raced = false;
  cloud.beforeSave = async () => {
    await new Promise(done => setTimeout(done, 1500));
    // Another device gets in first, once.
    if (!raced) cloud.put(s => ({ ...s, settings: { ...s.settings, distanceUnit: 'km' } }));
    raced = true;
  };
  await box.first().click();
  await app.page.waitForTimeout(1600);
  await box.nth(1).click();
  await expect.poll(() => firstSets(cloud), { timeout: 20_000 }).toEqual([true, true, false]);
  const saved = app.expectSaved(s => [s.settings.distanceUnit, ...s.draft!.entries[0].sets.map(x => x.completed)]);
  await saved.toEqual(['km', true, true, false]);
  expect(cloud.notebook!.state.settings.distanceUnit).toBe('km');
});

test('an outage is reported and recovered from', async ({ open }) => {
  const cloud = start(),
    app = await open(null, { cloud, signIn: true });
  await todayIsPushB(app);
  cloud.down = true;
  await app.page.getByRole('checkbox').first().click();
  // The connection is retried for a few seconds before saying anything.
  await expect(app.button('Settings: cloud sync needs attention')).toBeVisible({ timeout: 20_000 });
  await app.expectSaved(s => s.draft!.entries[0].sets[0].completed).toBe(true);
  cloud.down = false;
  await sync(app);
  expect(firstSets(cloud)[0]).toBe(true);
});

test('rest timers stay on the device and cause no uploads', async ({ open }) => {
  const cloud = start(),
    app = await open(null, { cloud, signIn: true });
  await todayIsPushB(app);
  await sync(app);
  const saves = cloud.saves;
  await app.press('Rest timer');
  await app.press('60s');
  await app.page.waitForTimeout(2500);
  expect(cloud.saves).toBe(saves);
});

test('an account and the device-only notebook stay separate', async ({ open }) => {
  const cloud = start(),
    app = await open(notebook(3), { cloud });
  await app.openSettings();
  await app.press('Sign in');
  await app.signIn(cloud);
  await todayIsPushB(app);
  await app.openSettings();
  await app.press('Sign out');
  app.account = 'device';
  await app.withoutAccount();
  expect((await app.saved()).history).toHaveLength(3);
});

test('notes dropped by an outdated device come back', async ({ open }) => {
  const cloud = start();
  cloud.notebook!.state.library[0].note = 'Seat 4';
  const app = await open(null, { cloud, signIn: true });
  await app.expectSaved(s => s.library[0].note).toBe('Seat 4');
  cloud.put(({ features: _features, ...s }) => ({
    ...s,
    settings: { ...s.settings, restSeconds: 120 },
    library: s.library.map(({ note: _note, ...e }) => e),
  }));
  await sync(app);
  await expect.poll(() => cloud.notebook!.state.library[0].note).toBe('Seat 4');
  await app.expectSaved(s => [s.library[0].note, s.settings.restSeconds]).toEqual(['Seat 4', 120]);
});
