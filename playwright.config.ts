import { defineConfig, devices } from '@playwright/test';

// Browser tests run against the built app in `dist`, so run `pnpm build` first.
export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { actionTimeout: 8_000, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    // On a developer's machine, use the browser that is already installed.
    { name: 'chromium', use: { ...devices['Pixel 7'], channel: process.env.CI ? undefined : 'msedge' } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
  ],
});
