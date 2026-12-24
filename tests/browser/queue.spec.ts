import type { Page } from '@playwright/test';
import { type App, expect, notebook, test, upNext } from './app.ts';

const order = (app: App) => app.expectSaved(s => s.queue.map(q => q.templateId).join());
const row = (page: Page, name: string) => page.locator('.queue-main').filter({ hasText: name }).first();

test('the queue restarts from any day and can be undone', async ({ open }) => {
  const app = await open(notebook()),
    before = await app.saved();
  await app.tab('Queue');
  await app.press('Restart');
  await app.press('Restart from Day 1');
  const restarted = app.expectSaved(s => [s.queue.length, s.cycle, s.queue[0].templateId, s.history.length]);
  await restarted.toEqual([10, before.cycle + 1, 'cardio', before.history.length]);
  await app.press('Undo');
  await app.expectSaved(s => [s.queue.length, s.cycle]).toEqual([before.queue.length, before.cycle]);
  await app.tab('Queue');
  await app.press('Restart');
  await app.page.locator('.choice').nth(6).click();
  await app.press('Restart from Day 7');
  await order(app).toBe('push-b,leg-b,pull-b,rest');
});

test('workouts can be created, added, repeated and removed', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-b')),
    { page } = app;
  await app.tab('Queue');
  await app.press('Add', true);
  await page.getByLabel('Search, or name a new workout').fill('Arm day');
  await app.press(/Create “Arm day”/);
  await page.getByRole('checkbox', { name: /Forearms/ }).click();
  await page.getByRole('checkbox', { name: /Calves/ }).click();
  await app.press(/^Save with 2/);
  await app.expectSaved(s => s.templates.find(t => t.name === 'Arm day')?.exercises.length).toBe(2);
  await app.press('Add', true);
  await app.choice('Arm day').click();
  await app.expectSaved(s => s.templates.find(t => t.id === s.queue.at(-1)!.templateId)!.name).toBe('Arm day');
  await row(page, 'Leg B').click();
  await app.press(/^Repeat/);
  await app.expectSaved(s => s.queue.filter(q => q.templateId === 'leg-b').length).toBe(2);
  await row(page, 'Leg B').click();
  await app.sheet.getByRole('button', { name: /^Remove from this cycle/ }).click();
  await app.expectSaved(s => s.queue.filter(q => q.templateId === 'leg-b').length).toBe(1);
  await row(page, 'Rest').click();
  await app.press('Preview');
  await expect(app.button('Do this today')).toBeVisible();
  await app.press('Back to current');
});

test('swiping and dragging', async ({ open, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium can simulate a moving finger');
  const app = await open(upNext(notebook(), 'push-b')),
    { page } = app;
  await app.tab('Queue');
  const cdp = await app.context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (name: string, distance: number) => {
    const box = (await row(page, name).boundingBox())!,
      x = box.x + box.width - 20,
      y = box.y + box.height / 2;
    await touch('touchStart', x, y);
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', x + (distance * i) / 10, y);
      await page.waitForTimeout(16);
    }
    await touch('touchEnd');
    await page.waitForTimeout(450);
  };
  const remove = page.locator('.queue-remove-button[tabindex="0"]');
  await swipe('Leg B', -110);
  await expect(page.getByRole('dialog'), 'a swipe is not a tap').toHaveCount(0);
  await expect(remove).toHaveCount(1);
  const box = (await row(page, 'Leg B').boundingBox())!;
  await page.touchscreen.tap(box.x + 120, box.y + 30);
  await expect(remove, 'tapping the swiped row only closes it').toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await swipe('Leg B', -300);
  await order(app).toBe('push-b,pull-b,rest');
  await app.press('Undo');
  await order(app).toBe('push-b,leg-b,pull-b,rest');

  const handle = (await page.locator('.queue-drag-handle').nth(1).boundingBox())!,
    x = handle.x + 20,
    y = handle.y + 30;
  await touch('touchStart', x, y);
  await page.waitForTimeout(260);
  for (let i = 1; i <= 12; i++) {
    await touch('touchMove', x, y + i * 14);
    await page.waitForTimeout(16);
  }
  await touch('touchEnd');
  await order(app).toBe('push-b,pull-b,rest,leg-b');
});

test('arrow keys reorder too', async ({ open }) => {
  const app = await open(upNext(notebook(), 'push-b'));
  await app.tab('Queue');
  await app.button('Reorder Leg B').press('ArrowDown');
  await order(app).toBe('push-b,pull-b,leg-b,rest');
});
