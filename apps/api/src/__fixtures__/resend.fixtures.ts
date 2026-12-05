import { env } from 'cloudflare:test';
import type { Hono } from 'hono';
import type { AuthVars } from '../auth-middleware';
import { D1SyncStore } from '../d1-store';
import type { Env } from '../env';

type App = Hono<{ Bindings: Env } & AuthVars>;

// base64 of the 24 bytes "cuewise-test-webhook-key".
export const WEBHOOK_SECRET = 'whsec_Y3Vld2lzZS10ZXN0LXdlYmhvb2sta2V5';
export const VIEWER_EMAIL = 'owner@cuewise.test';

export function receivedEvent(overrides: Record<string, unknown> = {}) {
  return {
    type: 'email.received',
    created_at: '2026-12-05T01:00:00.000Z',
    data: {
      email_id: 'em_1',
      created_at: '2026-12-05T01:00:00.000Z',
      from: 'ada@example.com',
      to: ['support@cuewise.app'],
      subject: 'Hello there',
      attachments: [],
      ...overrides,
    },
  };
}

export function inboxEvent() {
  return {
    type: 'inbox.email.received',
    created_at: '2026-12-05T02:00:00.000Z',
    data: {
      source: 'system',
      inbox_id: 'inb_1',
      thread_id: 'thr_1',
      email_id: 'em_2',
      email: {
        id: 'em_2',
        direction: 'inbound',
        from: 'grace@example.com',
        subject: 'Inbox hello',
        received_at: '2026-12-05T02:00:00.000Z',
      },
    },
  };
}

export async function svixSignature(
  secret: string,
  id: string,
  timestamp: string,
  body: string
): Promise<string> {
  const keyBytes = Uint8Array.from(atob(secret.replace(/^whsec_/, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${body}`)
  );
  return `v1,${btoa(String.fromCharCode(...new Uint8Array(mac)))}`;
}

export function nowSeconds(): string {
  return String(Math.floor(Date.now() / 1000));
}

export const inboxEnv = {
  ...env,
  RESEND_WEBHOOK_SECRET: WEBHOOK_SECRET,
  RESEND_INBOX_VIEWERS: VIEWER_EMAIL,
};

export async function postWebhook(
  app: App,
  event: unknown,
  options: { secret?: string; timestamp?: string; signature?: string } = {}
): Promise<Response> {
  const body = JSON.stringify(event);
  const timestamp = options.timestamp ?? nowSeconds();
  const signature =
    options.signature ??
    (await svixSignature(options.secret ?? WEBHOOK_SECRET, 'msg_1', timestamp, body));
  return app.request(
    '/v1/webhooks/resend',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'svix-id': 'msg_1',
        'svix-timestamp': timestamp,
        'svix-signature': signature,
      },
      body,
    },
    inboxEnv
  );
}

export async function getInbox(app: App, token: string): Promise<Response> {
  return app.request(
    '/v1/inbox/emails',
    { headers: { Authorization: `Bearer ${token}` } },
    inboxEnv
  );
}

export async function signedInAs(
  email: string | undefined
): Promise<{ token: string; userId: string }> {
  const store = new D1SyncStore(env.DB);
  const userId = await store.findOrCreateUser({
    provider: 'dev',
    providerSub: `u-${crypto.randomUUID()}`,
    email,
  });
  return { token: await store.createSession(userId, 'test-device'), userId };
}
