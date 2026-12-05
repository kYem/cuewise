import { logger } from '@cuewise/shared';
import type { Hono } from 'hono';
import type { AuthVars } from '../auth-middleware';
import { D1InboxStore } from '../d1-inbox-store';
import type { Env } from '../env';
import type { AppDepsResolved } from '../index';
import { problem } from '../problem-details';
import { receivedEmail, verifyResendSignature } from '../resend-webhook';

export const RESEND_WEBHOOK_PATH = '/v1/webhooks/resend';
const RESEND_RECEIVING_URL = 'https://resend.com/emails/receiving';
// The receiving event is metadata only, so a real delivery is a few KB.
const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

function viewerEmails(env: Env): Set<string> {
  return new Set(
    (env.RESEND_INBOX_VIEWERS ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function registerInboxRoutes(
  app: Hono<{ Bindings: Env } & AuthVars>,
  deps: AppDepsResolved
): void {
  app.post(RESEND_WEBHOOK_PATH, async (c) => {
    const secret = c.env.RESEND_WEBHOOK_SECRET;
    if (!secret) {
      logger.error('Resend webhook received but RESEND_WEBHOOK_SECRET is unset');
      return problem('internal');
    }
    if (Number(c.req.header('Content-Length')) > MAX_WEBHOOK_BODY_BYTES) {
      return problem('payload_too_large');
    }
    const body = await c.req.text();
    const now = Date.now();
    const verified = await verifyResendSignature(
      secret,
      {
        id: c.req.header('svix-id'),
        timestamp: c.req.header('svix-timestamp'),
        signature: c.req.header('svix-signature'),
      },
      body,
      now
    );
    if (!verified) {
      return problem('unauthorized', { detail: 'Webhook signature did not verify.' });
    }
    let event: unknown;
    try {
      event = JSON.parse(body);
    } catch {
      return problem('invalid_request', { detail: 'Body must be JSON.' });
    }
    const email = receivedEmail(event, now);
    if (email !== null) {
      await new D1InboxStore(c.env.DB).recordEmail(email);
    }
    return c.body(null, 204);
  });

  app.get('/v1/inbox/emails', async (c) => {
    const email = await deps.storeFactory(c.env.DB).getUserEmail(c.get('userId'));
    // Indistinguishable from a route that does not exist, for every account but the operator's.
    if (email === null || !viewerEmails(c.env).has(email.toLowerCase())) {
      return problem('not_found');
    }
    const emails = await new D1InboxStore(c.env.DB).listRecent();
    return c.json({
      emails: emails.map((row) => ({
        ...row,
        url: `${RESEND_RECEIVING_URL}/${encodeURIComponent(row.id)}`,
      })),
    });
  });
}
