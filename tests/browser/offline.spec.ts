import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, notebook, Site, test } from './app.ts';

test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium lets tests cut off an installed app');

test('an update waits for you, keeps your data, and the app works offline', async ({ open }) => {
  const site = await new Site().start(),
    next = mkdtempSync(path.join(tmpdir(), 'setlog-next-'));
  const app = await open(notebook(), { offlineWorker: true, site }),
    { page } = app;
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await app.reload();

  cpSync(site.dist, next, { recursive: true });
  const edit = (file: string, from: RegExp, to: string) => {
    const at = path.join(next, file);
    writeFileSync(at, readFileSync(at, 'utf8').replace(from, to));
  };
  edit('index.html', /name="description"\s+content="/, 'name="description" content="Newer build. ');
  edit('sw.js', /setlog-pwa-\w+/, 'setlog-pwa-newer');
  site.dist = next;
  await app.reload();
  await expect(page.getByText('A new version of Setlog is ready.')).toBeVisible();
  const version = () => page.locator('meta[name=description]').getAttribute('content');
  expect(await version(), 'nothing changes until you tap Update').not.toContain('Newer build');
  await app.press('Update');
  await expect.poll(version).toContain('Newer build');
  await app.withoutAccount();
  expect((await app.saved()).history).toHaveLength(24);

  site.stop();
  await app.context.setOffline(true);
  await app.reload();
  await app.openExercise('Chest Fly');
  await expect(page.locator('svg.progress-chart')).toBeVisible();
  await app.tab('Queue');
  await app.press('Add', true);
  await expect(page.getByLabel('Search, or name a new workout')).toBeVisible();
});
