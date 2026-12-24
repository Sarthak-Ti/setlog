import { backupJSON } from '../../lib/workouts.ts';
import { type App, expect, FakeCloud, notebook, test, upNext } from './app.ts';

const start = () => upNext(notebook(), 'push-b');
const openVersions = async (app: App) => {
  await app.openSettings();
  await app.press(/^Earlier versions/);
  await expect(app.sheet).toContainText('Earlier versions');
};
const finishToday = async (app: App) => {
  await app.page.getByRole('checkbox').first().click();
  await app.press('Finish workout');
  await app.press('Save workout');
};

test('going back a version shows what changes, and can be undone', async ({ open }) => {
  const state = start(),
    app = await open(state),
    { length } = state.history;
  await finishToday(app);
  await app.expectSaved(s => s.history.length).toBe(length + 1);
  await openVersions(app);
  await expect(app.choice(/^Start of/)).toHaveCount(1);
  await app.choice(/^Start of/).click();
  await expect(app.sheet).toContainText('This removes 1 session');
  await expect(app.sheet).toContainText('Push B');
  const [copy] = await Promise.all([app.page.waitForEvent('download'), app.press('Download a copy')]);
  expect(copy.suggestedFilename()).toContain('earlier-version');

  await app.press('Restore this version');
  await expect(app.page.locator('.sheet')).toHaveCount(0);
  await expect(app.page.getByRole('heading', { name: 'Push B' })).toBeVisible();
  await app.expectSaved(s => s.history.length).toBe(length);
  await app.press('Undo');
  await app.expectSaved(s => s.history.length).toBe(length + 1);

  // The version you left is in the list too, and survives a reload.
  await app.reload();
  await openVersions(app);
  await app.choice(/Before going back/).click();
  await expect(app.sheet).toContainText('Your logged sessions are the same ones');
});

test('a deleted session can be brought back later', async ({ open }) => {
  const app = await open(notebook(6)),
    { page } = app;
  await app.tab('History');
  await page.locator('.history-row').first().click();
  await app.press(/^Delete/);
  await app.confirm.getByRole('button', { name: 'Delete' }).click();
  await app.expectSaved(s => s.history.length).toBe(5);
  await app.reload();
  await openVersions(app);
  await app.choice(/^Start of/).click();
  await expect(app.sheet).toContainText('This brings back 1 session');
  await app.press('Restore this version');
  await app.expectSaved(s => s.history.length).toBe(6);
});

test('restoring a backup keeps the notebook it replaced', async ({ open }) => {
  const app = await open(notebook(12)),
    buffer = Buffer.from(backupJSON(notebook(3)));
  const file = app.page.locator('input[type=file]');
  await file.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
  await app.press('Back up & restore');
  await app.expectSaved(s => s.history.length).toBe(3);
  await openVersions(app);
  await app.page
    .locator('.choice')
    .filter({ hasText: /Before restoring a backup|^Start of/ })
    .first()
    .click();
  await app.press('Restore this version');
  await app.expectSaved(s => s.history.length).toBe(12);
});

test('a damaged notebook can go back to an earlier version', async ({ open }) => {
  const state = start(),
    app = await open(state);
  await finishToday(app);
  await app.expectSaved(s => s.history.length).toBe(state.history.length + 1);
  await app.damage();
  await app.page.reload();
  await app.press('Use without an account');
  await app.press('Use an earlier version');
  await app.choice(/^Start of/).click();
  await app.press('Restore this version');
  await app.ready();
  await app.reload();
  expect((await app.saved()).history).toHaveLength(state.history.length);
});

test('going back on one device reaches the others', async ({ open }) => {
  const cloud = new FakeCloud(start()),
    { length } = cloud.notebook!.state.history,
    phone = await open(null, { cloud, signIn: true }),
    laptop = await open(null, { cloud, signIn: true, desktop: true });
  await expect(phone.page.getByRole('heading', { name: 'Push B' })).toBeVisible();
  await finishToday(phone);
  await expect.poll(() => cloud.notebook!.state.history.length).toBe(length + 1);
  const sync = async () => {
    await laptop.openSettings();
    await laptop.press('Sync now');
    await expect(laptop.sheet.getByText('Synced to cloud')).toBeVisible();
    await laptop.closeSheet();
  };
  await sync();
  await laptop.expectSaved(s => s.history.length).toBe(length + 1);
  await openVersions(phone);
  await phone.choice(/^Start of/).click();
  await phone.press('Restore this version');
  await expect.poll(() => cloud.notebook!.state.history.length).toBe(length);
  await sync();
  await laptop.expectSaved(s => s.history.length).toBe(length);
});

test('workouts still save when versions cannot be stored', async ({ open }) => {
  const state = start(),
    app = await open(state);
  await app.page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, version) {
      if (name === 'setlog-versions') throw new Error('Storage is full');
      return open.call(this, name, version);
    };
  });
  await app.reload();
  await finishToday(app);
  await app.expectSaved(s => s.history.length).toBe(state.history.length + 1);
  await openVersions(app);
  await expect(app.sheet.getByRole('alert')).toBeVisible();
});
