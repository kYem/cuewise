import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import app from './index';
import { RESEND_WEBHOOK_PATH } from './routes/inbox';
import { NOTION_CALLBACK_PATH } from './routes/notion';

const PUBLIC_ROUTES = new Set([
  'GET /v1/health',
  'POST /v1/auth/token',
  'GET /v1/auth/apple/start',
  'POST /v1/auth/apple/callback',
  'GET /v1/auth/google/start',
  'GET /v1/auth/google/callback',
  `GET ${NOTION_CALLBACK_PATH}`,
  'POST /v1/weather',
  'POST /v1/weather/search',
  `POST ${RESEND_WEBHOOK_PATH}`,
]);

const handlers = app.routes
  .filter((route) => route.method !== 'ALL')
  .map((route) => `${route.method} ${route.path}`);
const guarded = [...new Set(handlers)].filter((route) => !PUBLIC_ROUTES.has(route));

describe('route authentication', () => {
  it('lists every public route it exempts', () => {
    for (const route of PUBLIC_ROUTES) {
      expect(handlers).toContain(route);
    }
  });

  it.each(guarded)('%s answers 401 without a session', async (route) => {
    const [method, pattern] = route.split(' ');
    const path = pattern.replace(/:\w+/g, 'probe');

    const res = await app.request(path, { method }, env);

    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
  });
});
