import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import {
  getInbox,
  inboxEvent,
  postWebhook,
  receivedEvent,
  signedInAs,
  VIEWER_EMAIL,
} from '../__fixtures__/resend.fixtures';
import { D1InboxStore, INBOX_RETENTION_MS } from '../d1-inbox-store';
import app from '../index';

describe('POST /v1/webhooks/resend', () => {
  it('stores a signed received-email notice', async () => {
    const res = await postWebhook(app, receivedEvent());

    expect(res.status).toBe(204);
    expect(await new D1InboxStore(env.DB).listRecent()).toHaveLength(1);
  });

  it('refuses a delivery whose signature does not verify', async () => {
    const res = await postWebhook(app, receivedEvent(), { signature: 'v1,AAAA' });

    expect(res.status).toBe(401);
    expect(await new D1InboxStore(env.DB).listRecent()).toHaveLength(0);
  });

  it('stores a redelivered email once', async () => {
    await postWebhook(app, receivedEvent());
    await postWebhook(app, receivedEvent());

    expect(await new D1InboxStore(env.DB).listRecent()).toHaveLength(1);
  });

  it('acknowledges other event types without storing them', async () => {
    const res = await postWebhook(app, { type: 'email.sent', data: { email_id: 'em_9' } });

    expect(res.status).toBe(204);
    expect(await new D1InboxStore(env.DB).listRecent()).toHaveLength(0);
  });

  it('fails closed while the signing secret is unset', async () => {
    const res = await app.request(
      '/v1/webhooks/resend',
      { method: 'POST', body: JSON.stringify(receivedEvent()) },
      { ...env, RESEND_WEBHOOK_SECRET: '' }
    );

    expect(res.status).toBe(500);
  });
});

describe('GET /v1/inbox/emails', () => {
  it('lists notices newest first with a link into Resend', async () => {
    await postWebhook(app, receivedEvent());
    await postWebhook(app, inboxEvent());
    const { token } = await signedInAs(VIEWER_EMAIL);

    const body = await (await getInbox(app, token)).json<{
      emails: { id: string; url: string }[];
    }>();

    expect(body.emails.map((email) => email.id)).toEqual(['em_2', 'em_1']);
    expect(body.emails[1]?.url).toBe('https://resend.com/emails/receiving/em_1');
  });

  it('matches the viewer email case-insensitively', async () => {
    const { token } = await signedInAs(VIEWER_EMAIL.toUpperCase());

    expect((await getInbox(app, token)).status).toBe(200);
  });

  it('answers 404 to an account that is not a viewer', async () => {
    const { token } = await signedInAs('someone@example.com');

    expect((await getInbox(app, token)).status).toBe(404);
  });

  it('answers 404 to an account with no email', async () => {
    const { token } = await signedInAs(undefined);

    expect((await getInbox(app, token)).status).toBe(404);
  });
});

describe('D1InboxStore.purgeOlderThan', () => {
  it('drops notices past the retention window', async () => {
    const store = new D1InboxStore(env.DB);
    const now = Date.parse('2026-12-20T00:00:00.000Z');
    await store.recordEmail({ id: 'old', sender: 'a', subject: 's', receivedAt: 0 });
    await store.recordEmail({ id: 'new', sender: 'a', subject: 's', receivedAt: now });

    expect(await store.purgeOlderThan(now - INBOX_RETENTION_MS)).toBe(1);
    expect((await store.listRecent()).map((email) => email.id)).toEqual(['new']);
  });
});
