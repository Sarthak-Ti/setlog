import { expect, notebook, test, upNext } from './app.ts';

test('a strength workout: weights, sets, swaps, new exercises and cardio save together', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-a')),
    { page } = app;
  const weight = page.getByLabel(/set 1 weight$/).first(),
    done = page.getByRole('checkbox');
  await weight.click();
  await weight.pressSequentially('22.5');
  await app.press(/^Increase .* set 1 weight/);
  await expect(weight, 'typing replaces the number, then + adds a step').toHaveValue('27.5');

  await done.first().click();
  await weight.click();
  await weight.press('Backspace');
  await expect(done.first(), 'clearing a finished set keeps it checked').toBeChecked();
  await weight.pressSequentially('30');
  await weight.press('Enter');
  const first = app.expectSaved(s => [s.draft!.entries[0].sets[0].weight, s.draft!.entries[0].sets[0].completed]);
  await first.toEqual([30, true]);

  const second = page.getByLabel(/set 2 weight$/).first();
  await second.fill('');
  await done.nth(1).click();
  await expect(page.getByText(/Enter a weight and reps first/).first()).toBeVisible();
  await app.press(/^Add a set to/);
  await app.expectSaved(s => s.draft!.entries[0].sets.length).toBe(4);

  const options = app.button(/^Options for/).nth(1);
  await options.click();
  await app.press(/^Swap/);
  await page.getByLabel('Search, or name a new exercise').fill('leg curl');
  await app.choice('Leg Curl').click();
  await app.expectSaved(s => s.draft!.entries[1].name).toBe('Leg Curl');

  await app.press(/^Options for Leg Curl/);
  await app.press(/^Weight settings/);
  await app.press('2.5 lbs');
  const step = app.expectSaved(s => [s.draft!.entries[1].step, s.library.find(e => e.name === 'Leg Curl')!.step]);
  await step.toEqual([2.5, 2.5]);
  await app.closeSheet();

  await app.press('Add exercise');
  await page.getByLabel('Search, or name a new exercise').fill('Pec Deck');
  await app.press(/^Create/);
  await app.expectSaved(s => [s.draft!.entries.at(-1)!.name, s.library.at(-1)!.name]).toEqual(['Pec Deck', 'Pec Deck']);

  await app.press('Add cardio');
  await app.press('Elliptical');
  await page.getByLabel('Cardio duration in minutes').fill('15');
  const before = (await app.saved()).history.length;
  await app.press('Finish workout');
  await app.press('Save workout');
  await app.expectSaved(s => s.history.length).toBe(before + 2);
  const added = (await app.saved()).history.slice(0, 2);
  expect(added.map(s => s.kind).sort()).toEqual(['cardio', 'strength']);
  expect(await page.evaluate(() => scrollY), 'the next workout opens at the top').toBe(0);
  await app.press('Undo');
  await app.expectSaved(s => s.history.length, 'finishing can be undone').toBe(before);
});

test('a cardio day accepts any type and survives a reload', async ({ open }) => {
  const app = await open(upNext(notebook(), 'cardio')),
    { page } = app;
  await app.press('Other');
  await app.choice('Rowing').click();
  await expect(app.button('Rowing')).toHaveAttribute('aria-pressed', 'true');
  await app.press('Other');
  await page.getByLabel('Search, or type your own').fill('jump rope');
  await page.getByLabel('Search, or type your own').press('Enter');
  await page.getByLabel('Cardio duration in minutes').fill('12.5');
  await app.expectSaved(s => s.draft!.cardio.duration).toBe(12.5);
  await app.reload();
  await expect(app.button('Jump rope')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Cardio duration in minutes')).toHaveValue('12.5');
  await app.press('Finish workout');
  await app.press('Save workout');
  await app.expectSaved(s => s.history[0].cardio.activity).toBe('Jump rope');
});

test('the rest timer counts, adds time and pauses', async ({ open }) => {
  const app = await open(notebook(3)),
    time = app.page.locator('.dock-time');
  await app.press('Rest timer');
  await app.press('60s');
  await expect(time).toHaveText(/00:5\d/);
  await app.press('Add 30 seconds');
  await expect(time).toHaveText(/01:2\d/);
  await app.press('Pause timer');
  await expect(app.button('Resume timer')).toBeVisible();
  const paused = await time.innerText();
  await app.page.waitForTimeout(1300);
  expect(await time.innerText()).toBe(paused);
  await app.press('Resume timer');
  await app.press('Dismiss timer');
  await expect(time).toHaveCount(0);
});

test('a finished rest timer says so and clears itself', async ({ open }) => {
  const state = notebook(3);
  state.timer = { endsAt: Date.now() + 6000, duration: 90, pausedRemaining: null };
  const app = await open(state);
  await expect(app.page.getByText('Rest over')).toBeVisible({ timeout: 14_000 });
  await app.expectSaved(s => s.timer.endsAt).toBeNull();
});

test('notes stay with the exercise', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-b')),
    { page } = app,
    note = page.getByRole('textbox', { name: 'Note for Flat DB Press' });
  await app.press(/^Options for Flat DB/);
  await app.press(/^Add a note/);
  await note.fill('Bench on the first notch\nElbows in');
  await app.press('Done');
  await app.press(/^Edit note for Flat DB Press/);
  await note.fill('Bench on the second notch');
  await page.mouse.click(195, 30);
  const saved = app.expectSaved(s => s.library.find(e => e.name === 'Flat DB Press')!.note, 'tapping outside saves');
  await saved.toBe('Bench on the second notch');
  expect((await app.saved()).draft!.startedAt, 'a note alone does not start the workout').toBeNull();
  await app.openExercise('Flat DB Press');
  await expect(page.getByText('Bench on the second notch')).toBeVisible();
});

test('previews, the last workout, and extra rest days', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-b')),
    { page } = app;
  await page.locator('.chip').filter({ hasText: 'Pull B' }).first().click();
  await app.press('Do this today');
  await app.expectSaved(s => s.draft!.name).toBe('Pull B');
  await expect(app.button('Do this today')).toHaveCount(0);
  await app.press('Workout options');
  await app.press(/^Open last workout/);
  await expect(page.getByLabel('Workout date')).toBeVisible();
  await app.closeSheet();
  for (let i = 0; i < 2; i++) {
    await app.press('Workout options');
    await app.press(/extra rest day/);
    await app.press('Log rest day');
    await expect(app.confirm).toHaveCount(0);
  }
  await expect(page.getByText(/already logged/).first()).toBeVisible();
});

test('typing right after tapping a number keeps every digit, even on a slow phone', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-a')),
    weight = app.page.getByLabel(/set 1 weight$/).first();
  await app.page.evaluate(() => {
    window.requestAnimationFrame = run => window.setTimeout(() => run(performance.now()), 250);
  });
  await weight.click();
  await weight.pressSequentially('2');
  await app.page.waitForTimeout(400);
  await weight.pressSequentially('2.5');
  await expect(weight).toHaveValue('22.5');
});

test('a slow press selects a number, and a second tap places the cursor in it', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-a')),
    weight = app.page.getByLabel(/set 1 weight$/).first(),
    selected = () => weight.evaluate((e: HTMLInputElement) => e.selectionEnd! - e.selectionStart!);
  await weight.click({ delay: 200 });
  await expect.poll(selected).toBe((await weight.inputValue()).length);
  await app.page.waitForTimeout(600);
  await weight.click();
  await expect.poll(selected).toBe(0);
});
