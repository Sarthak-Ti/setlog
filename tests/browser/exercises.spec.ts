import { expect, notebook, test, upNext } from './app.ts';

test('the chart shows each session and opens it for editing', async ({ open }) => {
  const app = await open(notebook()),
    { page } = app,
    value = page.locator('.chart-detail .num'),
    count = (await app.saved()).history.length;
  await app.openExercise('Chest Fly');
  const latest = await value.innerText(),
    chart = page.locator('svg.progress-chart');
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.boundingBox())!;
  await page.touchscreen.tap(box.x + 60, box.y + box.height / 2);
  await expect(value, 'a tap picks the nearest session').not.toHaveText(latest);
  await app.press('Next point');
  await expect(page.locator('.chart-detail')).toContainText('from');
  await app.press('Volume');
  await expect(value).toContainText('volume');

  await app.press('Open this workout');
  const weight = page.getByLabel(/saved set 1 weight/).first();
  await weight.fill('61.5');
  await page.mouse.click(5, 20);
  await expect(page.getByText('Discard your changes?')).toBeVisible();
  await app.press('Cancel');
  await expect(weight, 'edits are kept').toHaveValue('61.5');
  await app.press('Save changes');
  await app.expectSaved(s => s.history.some(h => h.entries.some(e => e.sets[0].weight === 61.5))).toBe(true);
  await expect(app.page.locator('.sheet')).toHaveCount(0);

  await app.press('Open this workout');
  await page.getByLabel('Workout date').fill('2025-10-02');
  await app.press('Save changes');
  await app.expectSaved(s => s.history.some(h => /^2025-10-0[123]/.test(h.completedAt!))).toBe(true);
  await expect(app.page.locator('.sheet')).toHaveCount(0);
  await app.press('Open this workout');
  await app.press(/Delete this workout/);
  await app.confirm.getByRole('button', { name: 'Delete' }).click();
  await app.expectSaved(s => s.history.length).toBe(count - 1);
  await app.press('Undo');
  await app.expectSaved(s => s.history.length).toBe(count);
});

test('renaming, merging and deleting', async ({ open }) => {
  const app = await open(notebook()),
    { page } = app;
  await app.openExercise('Chest Fly');
  await app.press('Manage Chest Fly');
  await expect(app.button(/^Delete/), 'an exercise in use stays').toBeDisabled();
  await app.press('Rename');
  await page.getByLabel('Exercise name').fill('leg curl');
  await app.press('Save name');
  await expect(page.getByText(/already has this name/)).toBeVisible();
  await page.getByLabel('Exercise name').fill('Cable Fly');
  await app.press('Save name');
  await app.expectSaved(s => JSON.stringify(s).includes('"Chest Fly"')).toBe(false);
  await app.press('Manage Cable Fly');
  await app.press(/^Merge a duplicate/);
  await page.locator('.choice').first().click();
  await expect(page.getByText('Merge these exercises?')).toBeVisible();
  await app.press('Cancel');
});

test('switching between total and per-hand weight relabels every session', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-b')),
    { page } = app;
  const mine = async () => {
    const s = await app.saved();
    return [...s.history, s.draft!].flatMap(h => h.entries).filter(e => e.exerciseId === 'ex-13');
  };
  const numbers = async () => (await mine()).map(e => e.sets.map(s => [s.id, s.weight, s.reps])),
    before = await numbers();
  expect(before.length).toBeGreaterThan(1);
  await app.openExercise('Overhead Shoulder Press');
  await app.press('Total', true);
  await expect.poll(async () => (await mine()).some(e => e.perHand)).toBe(false);
  expect(await numbers()).toEqual(before);
  await expect(app.button('Undo'), 'nothing covers the page').toHaveCount(0);
  await app.press('Per hand', true);
  await expect.poll(async () => (await mine()).every(e => e.perHand)).toBe(true);
  await app.tab('Today');
  await app.press(/^Options for Overhead/);
  await app.press(/^Weight settings/);
  await page.getByRole('switch', { name: 'Weight is per hand' }).click();
  await expect.poll(async () => (await mine()).some(e => e.perHand), { message: 'Today does the same' }).toBe(false);
});

test('muscles can be changed and reset', async ({ open }) => {
  const app = await open(notebook()),
    { page } = app,
    muscles = () => app.expectSaved(s => s.library.find(e => e.name === 'Flat DB Press')!.muscles?.indirect.join());
  await app.openExercise('Flat DB Press');
  await expect(page.getByText('Chest · ½ Triceps · ½ Front delts')).toBeVisible();
  await app.press(/^Muscles worked/);
  await page.getByRole('group', { name: 'Side delts share' }).getByRole('button', { name: '½' }).click();
  await muscles().toBe('triceps,front-delts,side-delts');
  await app.press('Use the suggested muscles');
  await muscles().toBeUndefined();
});

test('an exercise opens from the workout, and going back returns to the same place', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-b')),
    { page } = app,
    link = page.getByRole('button', { name: /history and details/ }).last(),
    name = (await link.innerText()).trim();
  await link.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  expect(scroll).toBeGreaterThan(100);
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page.getByRole('tab', { name: 'Exercises' })).toHaveAttribute('aria-selected', 'true');
  await app.press('Back to workout');
  await expect(link).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
  expect((await app.saved()).draft!.startedAt, 'looking does not start the workout').toBeNull();
  // The tab itself still opens the full list.
  await app.tab('Exercises');
  await expect(page.getByLabel('Search saved exercises')).toBeVisible();
});
