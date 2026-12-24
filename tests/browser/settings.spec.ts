import { readFileSync } from 'node:fs';
import { expect, notebook, test } from './app.ts';

test('preferences save, and a backup can be exported and restored', async ({ open }) => {
  const app = await open(notebook()),
    { page } = app,
    html = page.locator('html');
  await app.openSettings();
  await app.press('Dark', true);
  await expect(html).toHaveClass(/dark/);
  await app.press('Light', true);
  await expect(html).not.toHaveClass(/dark/);
  await app.press('Match device');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(html).toHaveClass(/dark/);
  await app.press('120s');
  await app.press('Kilometers');
  await page.getByRole('switch', { name: /after each set/ }).click();
  const saved = app.expectSaved(s => [s.settings.restSeconds, s.settings.distanceUnit, s.settings.autoTimer]);
  await saved.toEqual([120, 'km', true]);

  const [download] = await Promise.all([page.waitForEvent('download'), app.press(/^Export backup/)]);
  const buffer = readFileSync((await download.path())!);
  expect(JSON.parse(buffer.toString()).data.history).toHaveLength(24);
  await app.press('Miles');
  await app.expectSaved(s => s.settings.distanceUnit).toBe('mi');
  const file = page.locator('input[type=file]');
  await file.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer });
  await app.press('Back up & restore');
  await app.expectSaved(s => s.settings.distanceUnit).toBe('km');
});

test('every tab fits the screen, with buttons big enough to tap', async ({ open }) => {
  const app = await open(notebook());
  for (const width of [390, 320]) {
    await app.page.setViewportSize({ width, height: 700 });
    // Compare with the requested width: Chromium widens the page to hide an overflow.

    for (const tab of ['Today', 'Queue', 'History', 'Exercises'] as const) {
      await app.tab(tab);
      const layout = await app.page.evaluate(
        screenWidth => ({
          overflow: Math.max(0, document.documentElement.scrollWidth - screenWidth),
          small: [...document.querySelectorAll('button')]
            .filter(b => b.offsetParent && b.tabIndex >= 0 && (b.offsetWidth < 28 || b.offsetHeight < 36))
            .map(b => b.ariaLabel || b.innerText),
        }),
        width,
      );
      expect(layout, `${tab} at ${width}px`).toEqual({ overflow: 0, small: [] });
    }
  }
});

test('a desktop window with a long history', async ({ open }) => {
  const app = await open(notebook(400), { desktop: true }),
    { page } = app;
  await app.openExercise('Chest Fly');
  const box = (await page.locator('svg.progress-chart').boundingBox())!,
    seen = new Set<string>();
  await page.mouse.move(box.x + 200, box.y + 80);
  await page.mouse.down();
  for (let i = 0; i < 8; i++) {
    await page.mouse.move(box.x + 200 + i * 40, box.y + 80);
    seen.add(await page.locator('.chart-detail').innerText());
  }
  await page.mouse.up();
  expect(seen.size, 'dragging moves through the points').toBeGreaterThan(2);
  await app.tab('History');
  await expect(page.locator('.history-row')).toHaveCount(50);
  await app.press(/Show 50 more/);
  await expect(page.locator('.history-row')).toHaveCount(100);
});
