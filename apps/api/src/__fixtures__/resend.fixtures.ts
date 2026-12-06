import { env } from 'cloudflare:test';
import { vi } from 'vitest';
import { createApp } from '../index';
import type { ResendFetch } from '../resend-client';
import { TEST_PROVIDER_KEY } from './notion.fixtures';

export const TEST_RESEND_KEY = 're_test_key';

export const resendEnv = { ...env, PROVIDER_TOKEN_KEY: TEST_PROVIDER_KEY };

/** One received email as Resend's list endpoint answers it. */
export function resendEmail(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    to: ['support@cuewise.app'],
    from: `${id}@example.com`,
    created_at: '2026-12-05T12:00:00.000Z',
    subject: `Subject ${id}`,
    attachments: [],
    ...overrides,
  };
}

/** One inbox as Resend's inbox list answers it. */
export function resendInbox(address: string) {
  return { object: 'inbox', id: `inbox_${address}`, email_address: address, unread: 0 };
}

/** One thread as an inbox's thread list answers it. */
export function resendThread(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    subject: `Subject ${id}`,
    from: `${id}@example.com`,
    to: ['support@cuewise.app'],
    received_at: '2026-12-05T12:00:00.000Z',
    read: false,
    folder: 'inbox',
    ...overrides,
  };
}

/** A Resend stand-in answering by path; a path with no answer gets an empty list. */
export function resendRoutes(routes: Record<string, { status?: number; body: unknown }>) {
  return vi.fn<ResendFetch>(async (url) => {
    const path = new URL(url).pathname;
    const answer = routes[path] ?? { body: { data: [] } };
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
  });
}

/** A Resend stand-in answering every call with one status and body. */
export function resendAnswering(status: number, body: unknown = { data: [] }) {
  return vi.fn<ResendFetch>(
    async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  );
}

export function resendApp(fetchFn: ResendFetch) {
  return createApp({ resendFetch: fetchFn });
}

type App = ReturnType<typeof resendApp>;

export function putResendKey(app: App, token: string, body: unknown = { apiKey: TEST_RESEND_KEY }) {
  return app.request(
    '/v1/integrations/resend',
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    resendEnv
  );
}

export function resendRequest(app: App, token: string, path: string, method = 'GET') {
  return app.request(path, { method, headers: { Authorization: `Bearer ${token}` } }, resendEnv);
}
