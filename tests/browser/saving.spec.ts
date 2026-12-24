import { backupJSON } from '../../lib/workouts.ts';
import { App, expect, notebook, test, upNext } from './app.ts';

test('fast typing and two tabs never lose an edit', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-a')),
    notes = app.page.getByPlaceholder(/remember next time/),
    text = 'fast typing '.repeat(8).trim();
  await notes.pressSequentially(text);
  await app.expectSaved(s => s.draft!.notes).toBe(text);
  await expect(app.page.getByText('Saved on this device')).toBeVisible();

  const other = new App(await app.context.newPage(), app.url);
  await other.page.goto(app.url);
  await other.withoutAccount();
  await other.openSettings();
  await other.press('Kilometers');
  await other.expectSaved(s => s.settings.distanceUnit).toBe('km');
  await notes.press('End');
  await notes.pressSequentially('!');
  await app.expectSaved(s => [s.settings.distanceUnit, s.draft!.notes]).toEqual(['km', text + '!']);
});

test('a damaged notebook is reported, not overwritten', async ({ open }) => {
  const app = await open(notebook()),
    { page } = app;
  await app.damage();
  await page.reload();
  await app.press('Use without an account');
  await expect(page.getByText('Your notebook needs attention')).toBeVisible();
  expect((await app.saved()).history, 'the workouts are still there').toHaveLength(24);
});

test('a backup can replace a damaged notebook', async ({ open }) => {
  const app = await open(notebook(6)),
    { page } = app,
    buffer = Buffer.from(backupJSON(notebook(12)));
  await app.damage();
  await page.reload();
  await app.press('Use without an account');
  await expect(page.getByText('Your notebook needs attention')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
  await app.confirm.getByRole('button', { name: 'Restore backup' }).click();
  await app.ready();
  await expect(page.getByText(/couldn’t be saved/)).toHaveCount(0);
  await app.reload();
  expect((await app.saved()).history).toHaveLength(12);
});
