import { test as base, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import http from 'node:http';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { FakeCloud } from './cloud.ts';
import { finishWorkout, initialState, parseState, type AppState } from '../../lib/workouts.ts';

export { expect, FakeCloud };
const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

/** Serves a build at /setlog/, like GitHub Pages. Point `dist` elsewhere to publish an update. */
export class Site {
  dist = path.resolve('dist');
  url = '';
  private server = http.createServer((request, response) => {
    const file = new URL(request.url!, 'http://x').pathname.replace(/^\/setlog\//, '') || 'index.html';
    try {
      const body = readFileSync(path.join(this.dist, file));
      response.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); // prettier-ignore
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  async start() {
    await new Promise<void>(done => this.server.listen(0, '127.0.0.1', done));
    this.url = `http://127.0.0.1:${(this.server.address() as { port: number }).port}/setlog/`;
    return this;
  }
  stop() {
    this.server.close();
    this.server.closeAllConnections();
  }
}

/** A notebook with this many logged sessions, following the default plan, ending yesterday. */
export function notebook(sessions = 24): AppState {
  let state = initialState();
  const step = 36e5 * 40,
    start = Date.now() - sessions * step;
  for (let i = 0; state.history.length < sessions; i++) {
    const draft = structuredClone(state.draft!);
    draft.entries.forEach((entry, k) =>
      entry.sets.forEach((set, j) => {
        set.weight = 40 + k * 10 + Math.floor(state.history.length / 6) * 2.5;
        set.reps = 8 + ((i + j) % 3);
        set.completed = true;
      }),
    );
    if (draft.kind === 'cardio')
      draft.cardio = { ...draft.cardio, duration: 30 + (i % 10), distance: 3, activity: i % 4 ? 'Elliptical' : 'Run' };
    state = finishWorkout({ ...state, draft }, new Date(start + i * step).toISOString());
  }
  return parseState(JSON.parse(JSON.stringify(state)));
}
/** Move the queue along until this workout is next. */
export function upNext(state: AppState, templateId: string): AppState {
  for (let hour = 20; state.draft!.templateId !== templateId; hour--) {
    const draft = structuredClone(state.draft!);
    draft.entries.forEach(entry => entry.sets.forEach(set => Object.assign(set, { weight: 50, completed: true })));
    draft.cardio.duration = 20;
    state = finishWorkout({ ...state, draft }, new Date(Date.now() - hour * 36e5).toISOString());
  }
  return state;
}

/** One device: a page with the app open, and the shortcuts these tests share. */
export class App {
  errors: string[] = [];
  readonly page: Page;
  readonly context: BrowserContext;
  readonly url: string;
  account = 'device';
  constructor(page: Page, url: string) {
    this.page = page;
    this.context = page.context();
    this.url = url;
    page.on('pageerror', error => this.errors.push(error.message));
  }
  async withoutAccount() {
    await this.page.getByRole('button', { name: 'Use without an account' }).click();
    await this.ready();
  }
  async ready() {
    await this.page.getByRole('tab', { name: 'Today' }).waitFor();
  }
  async signIn(cloud: FakeCloud) {
    await this.page.getByLabel('Email').fill(cloud.email);
    await this.page.getByLabel('Password').fill(cloud.password);
    await this.page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await this.ready();
    this.account = cloud.userId;
  }
  async reload() {
    await this.page.reload();
    if (this.account === 'device') await this.withoutAccount();
    else await this.ready();
  }
  async tab(name: 'Today' | 'Queue' | 'History' | 'Exercises') {
    await this.page.getByRole('tab', { name }).click();
  }
  button(name: string | RegExp, exact = false): Locator {
    return this.page.getByRole('button', { name, exact });
  }
  press(name: string | RegExp, exact = false) {
    return this.button(name, exact).first().click();
  }
  /** The popup in front. */
  get sheet() {
    return this.page.getByRole('dialog').last();
  }
  get confirm() {
    return this.page.getByRole('alertdialog');
  }
  async closeSheet() {
    const open = await this.page.locator('.sheet').count();
    await this.page.locator('.sheet').last().getByRole('button', { name: 'Close', exact: true }).click();
    await expect(this.page.locator('.sheet')).toHaveCount(open - 1);
  }
  choice(text: string | RegExp) {
    return this.page.locator('.choice').filter({ hasText: text }).first();
  }
  async openExercise(name: string) {
    await this.tab('Exercises');
    await this.page.locator('.exercise-row').filter({ hasText: name }).first().click();
    await expect(this.page.getByRole('heading', { level: 1 })).toHaveText(name);
  }
  async openSettings() {
    await this.press(/^Settings/);
    await expect(this.page.locator('.sheet-title')).toHaveText('Settings');
  }
  /** Break the saved notebook, as a failing disk or a bad write might. */
  async damage() {
    const state = await this.saved();
    await put(this.page, { ...state, queue: 'broken' as never }, this.account);
  }
  /** What is actually saved, read straight from the browser's database. */
  async saved(): Promise<AppState> {
    const record = await this.page.evaluate(
      key =>
        new Promise<{ state: AppState }>((resolve, reject) => {
          const open = indexedDB.open('setlog-v2', 1);
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const get = open.result.transaction('notebooks').objectStore('notebooks').get(key);
            get.onsuccess = () => {
              open.result.close();
              resolve(get.result);
            };
          };
        }),
      this.account,
    );
    return record.state;
  }
  /** Wait until something about the saved notebook is true. */
  expectSaved<T>(pick: (state: AppState) => T, message?: string) {
    return expect.poll(async () => pick(await this.saved()), { message });
  }
}
export const put = (page: Page, state: AppState, account = 'device') =>
  page.evaluate(
    ([state, key]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('setlog-v2', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('notebooks');
        open.onsuccess = () => {
          const work = open.result.transaction('notebooks', 'readwrite');
          work.objectStore('notebooks').put({ state, base: null, revision: 0, dirty: false, lastSyncAt: null }, key);
          work.onerror = () => reject(work.error);
          work.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    [state, account] as const,
  );

type Options = { cloud?: FakeCloud; signIn?: boolean; desktop?: boolean; offlineWorker?: boolean; site?: Site };
export const test = base.extend<{ open: (state?: AppState | null, options?: Options) => Promise<App> }, { site: Site }>(
  {
    site: [
      async ({}, use) => {
        const site = await new Site().start();
        await use(site);
        site.stop();
      },
      { scope: 'worker' },
    ],
    /** Open the app on a new device. Any uncaught error on the page fails the test. */
    open: async ({ browser, contextOptions, site }, use, info) => {
      const apps: App[] = [];
      await use(async (state = null, { cloud = new FakeCloud(), signIn, desktop, offlineWorker, site: other } = {}) => {
        const phone = info.project.use;
        const context = await browser.newContext({
          ...contextOptions,
          userAgent: phone.userAgent,
          ...(desktop
            ? { viewport: { width: 1280, height: 900 } }
            : { viewport: phone.viewport, hasTouch: true, isMobile: true }),
          serviceWorkers: offlineWorker ? 'allow' : 'block',
          acceptDownloads: true,
        });
        await cloud.attach(context);
        const app = new App(await context.newPage(), (other ?? site).url);
        apps.push(app);
        await app.page.goto(app.url);
        if (state) {
          await put(app.page, state);
          await app.page.reload();
        }
        if (signIn) await app.signIn(cloud);
        else await app.withoutAccount();
        return app;
      });
      for (const app of apps) {
        if (info.status !== info.expectedStatus && !app.page.isClosed())
          await info.attach('screen', { body: await app.page.screenshot(), contentType: 'image/png' }).catch(() => {});
        await app.context.close();
        expect(app.errors, 'uncaught errors on the page').toEqual([]);
      }
    },
  },
);
