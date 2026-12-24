import { type App, expect, notebook, test } from './app.ts';

const volume = async (app: App, muscle: string) => {
  const row = app.page.locator('.volume-row').filter({ hasText: muscle }).first();
  return Number(await row.locator('.volume-value').innerText());
};
const openPlans = async (app: App) => {
  await app.tab('Queue');
  await app.press('Plans');
};

test('editing a plan asks before losing changes', async ({ open }) => {
  const app = await open(notebook()),
    { page } = app;
  await openPlans(app);
  await app.press(/^My plan/);
  await app.press('Edit days');
  await app.press(/^Day 2:/);
  const sets = page.getByLabel(/^Plan sets for/).first();
  await sets.click();
  await sets.press('End');
  await sets.press('Backspace');
  await sets.pressSequentially('4');
  await expect(sets).toHaveValue('4');
  await page.mouse.click(5, 20);
  await expect(page.getByText('Discard your changes?')).toBeVisible();
  await app.press('Cancel');
  await app.press(/^Workout for day 2/);
  await expect(page.locator('.sheet')).toHaveCount(3);
  // For a moment after a sheet opens, Escape still reaches the one below it.
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet'), 'Escape closes only the list').toHaveCount(2);
  await expect(page.getByText('Discard your changes?')).toHaveCount(0);
  await app.press('Options for day 2');
  await app.press('Move later');
  await app.press('Save plan');
  await app.expectSaved(s => s.planDays?.[2].exercises[0].sets).toBe(4);
});

test('a second plan: create, switch, undo, rename, copy and delete', async ({ open }) => {
  const app = await open(notebook()),
    { page } = app,
    before = await app.saved();
  await openPlans(app);
  await app.press('New plan');
  await page.getByLabel('Plan name').fill('my plan');
  await expect(page.getByText('Another plan already has this name.')).toBeVisible();
  await page.getByLabel('Plan name').fill('Upper / lower');
  await app.press('Continue');
  await expect(app.button('Save new plan'), 'an empty plan cannot be saved').toBeDisabled();

  await app.press('Add day');
  await page.getByLabel('Search, or name a new workout').fill('Upper');
  await app.press(/^Create “Upper”/);
  await page.getByRole('checkbox', { name: 'Include Flat DB Press' }).click();
  await page.getByRole('checkbox', { name: 'Include Cable Row' }).click();
  await page.getByLabel('Filter exercise checklist').fill('Barbell Bench Press');
  await app.press(/^Create “Barbell/);
  await app.press(/^Add with 3/);
  await app.press('Add day');
  await app.choice('Leg A').click();
  await app.press(/^Weekly sets by muscle/);
  await expect.poll(() => volume(app, 'Chest'), { message: 'the plan being edited is counted' }).toBe(21);
  await page.keyboard.press('Escape');
  await expect(app.button('Save new plan')).toBeVisible();
  await app.sheet.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('Discard your changes?'), 'an unsaved plan asks first').toBeVisible();
  await app.press('Cancel');
  await app.press('Save new plan');
  const added = app.expectSaved(s => [s.otherPlans?.length, s.otherPlans?.[0].days.length, s.queue.length]);
  await added.toEqual([1, 2, before.queue.length]);

  await app.press(/^Upper \/ lower/);
  await app.press(/^Switch to this plan/);
  await app.press('Start from Day 1');
  const switched = app.expectSaved(s => [s.planName, s.queue.length, s.draft!.name, s.otherPlans![0].name]);
  await switched.toEqual(['Upper / lower', 2, 'Upper', 'My plan']);
  expect((await app.saved()).history).toHaveLength(before.history.length);
  await app.press('Undo');
  const undone = app.expectSaved(s => [s.planName, s.queue.length, s.otherPlans!.length]);
  await undone.toEqual([undefined, before.queue.length, 1]);

  await openPlans(app);
  await app.press(/^Upper \/ lower/);
  await app.press('Edit days');
  await app.press('Options for day 2');
  await app.press(/^Switch to this plan at day 2/);
  await app.press('Switch plan');
  await app.expectSaved(s => [s.queue.length, s.draft!.name]).toEqual([1, 'Leg A']);
  await app.reload();
  await app.tab('Queue');
  await expect(page.locator('.bar')).toContainText('Upper / lower');

  await app.press('Plans');
  await app.press(/^Upper \/ lower/);
  await expect(app.button('Rename')).toBeVisible();
  await expect(app.button('Delete', true), 'the plan in use stays').toHaveCount(0);
  await app.press('Rename');
  await page.getByLabel('Plan name').fill('My plan');
  await app.press('Save name');
  await expect(page.getByRole('alert')).toContainText('already has this name');
  await page.getByLabel('Plan name').fill('UL');
  await app.press('Save name');
  await app.expectSaved(s => s.planName).toBe('UL');
  await app.press(/^My plan/);
  await app.press('Make a copy');
  await page.getByLabel('Plan name').fill('PPL 2');
  await app.press('Continue');
  await app.press('Save new plan');
  await app.expectSaved(s => s.otherPlans!.map(p => p.days.length)).toEqual([10, 10]);
  await app.press(/^PPL 2/);
  await app.press('Delete', true);
  await app.press('Delete plan');
  await app.expectSaved(s => s.otherPlans!.length).toBe(1);
});

test('weekly sets count helpers as half', async ({ open }) => {
  const app = await open(notebook());
  await app.tab('History');
  await app.press(/^Weekly sets by muscle/);
  await expect(app.page.locator('.volume-row')).toHaveCount(13);
  await app.press(/^Triceps,/);
  await expect(app.page.locator('.volume-from')).toContainText('(½)');
  await app.press('Planned');
  await expect.poll(() => volume(app, 'Chest')).toBe(6.3);
  expect(await volume(app, 'Biceps')).toBe(8.4);
});
