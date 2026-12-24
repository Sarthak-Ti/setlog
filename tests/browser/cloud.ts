import type { BrowserContext, Route } from '@playwright/test';
import { parseState, type AppState } from '../../lib/workouts.ts';

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * Stands in for Supabase: password sign-in, one notebook per account, and saves that are
 * refused unless they name the current revision. Several browser contexts can share one,
 * which is how these tests get two devices. Nothing ever reaches the real service.
 */
export class FakeCloud {
  readonly email = 'lifter@example.com';
  readonly password = 'correct-horse';
  readonly userId = '00000000-0000-4000-8000-000000000001';
  notebook: { state: AppState; revision: number } | null = null;
  /** Every save that was accepted, oldest first. */
  saves = 0;
  down = false;
  /** Runs before each save is applied, for example to slow it down or sneak in another one. */
  beforeSave: (() => Promise<void> | void) | null = null;

  constructor(state?: AppState) {
    if (state) this.notebook = { state: JSON.parse(JSON.stringify(state)), revision: 1 };
  }
  /** Save as if from some other device. */
  put(change: (state: AppState) => AppState) {
    const next = change(structuredClone(this.notebook!.state));
    this.notebook = { state: JSON.parse(JSON.stringify(next)), revision: this.notebook!.revision + 1 };
  }
  async attach(context: BrowserContext) {
    await context.route(/https:\/\/[^/]*supabase\.co\//, route => this.handle(route));
  }
  private session() {
    const now = Math.floor(Date.now() / 1000);
    const user = { id: this.userId, email: this.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString() }; // prettier-ignore
    const token = `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: this.userId, exp: now + 3600, role: 'authenticated' })}.${base64('signature')}`;
    return { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'refresh', user }; // prettier-ignore
  }
  private async handle(route: Route) {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname;
    const reply = (status: number, body?: unknown) =>
      route
        .fulfill({
          status,
          headers: { ...cors, 'content-type': 'application/json' },
          body: body === undefined ? '' : JSON.stringify(body),
        }) // prettier-ignore
        .catch(() => {});
    if (request.method() === 'OPTIONS') return reply(200);
    if (this.down) return route.abort().catch(() => {});
    if (path === '/auth/v1/token') {
      const body = request.postDataJSON();
      if (url.searchParams.get('grant_type') === 'password' && (body.email !== this.email || body.password !== this.password)) // prettier-ignore
        return reply(400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); // prettier-ignore
      return reply(200, this.session());
    }
    if (path === '/auth/v1/user') return reply(200, this.session().user);
    if (path === '/auth/v1/logout') return reply(204);
    // Row-level security: only a signed-in owner sees or changes a notebook.
    const token = (await request.headerValue('authorization'))?.split('.')[1];
    const owner = token ? JSON.parse(Buffer.from(token, 'base64url').toString()).sub : null;
    if (path === '/rest/v1/notebooks') {
      if (owner !== this.userId || url.searchParams.get('user_id') !== `eq.${this.userId}` || !this.notebook)
        return reply(200, []);
      const { state, revision } = this.notebook;
      return reply(200, [url.searchParams.get('select') === 'revision' ? { revision } : { state, revision }]);
    }
    if (path === '/rest/v1/rpc/save_notebook') {
      if (owner !== this.userId) return reply(403, { code: '42501', message: 'Sign in first' });
      const { p_state: state, p_expected_revision: expected } = request.postDataJSON();
      await this.beforeSave?.();
      if (expected !== (this.notebook?.revision ?? 0))
        return reply(409, { code: 'PT409', message: 'Notebook changed on another device' });
      parseState(structuredClone(state));
      this.notebook = { state, revision: expected + 1 };
      this.saves++;
      return reply(200, this.notebook);
    }
    return reply(200, []);
  }
}
