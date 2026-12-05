import { logger } from '@cuewise/shared';
import type { Hono } from 'hono';
import type { AuthVars } from '../auth-middleware';
import { decryptSecret, encryptSecret, requireProviderTokenKey, sha256Hex } from '../crypto-utils';
import type { Env } from '../env';
import { parseJsonBody } from '../http';
import type { AppDepsResolved } from '../index';
import { problem, requireNonEmptyString, type ValidationIssue } from '../problem-details';
import { listReceivedEmails, ResendKeyRejectedError } from '../resend-client';

const PROVIDER = 'resend';
const MAX_API_KEY_BYTES = 256;

/** Reads Resend, folding a refused key into 'rejected' and any other failure into the 503 to send. */
async function readResend<T>(read: () => Promise<T>): Promise<T | 'rejected' | Response> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof ResendKeyRejectedError) {
      return 'rejected';
    }
    logger.warn('Resend could not be read', { reason: (error as Error).name });
    return problem('upstream_unavailable', { detail: 'Please retry.' });
  }
}

export function registerResendRoutes(
  app: Hono<{ Bindings: Env } & AuthVars>,
  deps: AppDepsResolved
): void {
  // PUT, so the key rides the body: invocation logs record the URL and headers.
  app.put('/v1/integrations/resend', async (c) => {
    const body = await parseJsonBody(c);
    if (body instanceof Response) {
      return body;
    }
    const raw = (body as { apiKey?: unknown } | null)?.apiKey;
    const apiKey = typeof raw === 'string' ? raw.trim() : raw;
    const issues: ValidationIssue[] = [];
    requireNonEmptyString(apiKey, '/apiKey', issues, { maxLength: MAX_API_KEY_BYTES });
    if (issues.length > 0 || typeof apiKey !== 'string') {
      return problem('invalid_request', { errors: issues });
    }
    const key = requireProviderTokenKey(c.env);
    if (key === null) {
      return problem('internal');
    }
    const checked = await readResend(() => listReceivedEmails(deps.resendFetch, apiKey, 1));
    if (checked === 'rejected') {
      return problem('provider_key_invalid', {
        detail: 'Resend refused that key. It needs full access to read received mail.',
      });
    }
    if (checked instanceof Response) {
      return checked;
    }
    const sealed = await encryptSecret(apiKey, key);
    await deps.storeFactory(c.env.DB).putProviderGrant(c.get('userId'), PROVIDER, {
      ciphertext: sealed.ciphertext,
      iv: sealed.iv,
      refreshCiphertext: null,
      refreshIv: null,
      workspace: null,
      tokenFingerprint: await sha256Hex(apiKey),
    });
    return c.body(null, 204);
  });

  // Nothing to revoke upstream: Resend keys are only deleted from the user's own dashboard.
  app.delete('/v1/integrations/resend', async (c) => {
    await deps.storeFactory(c.env.DB).takeProviderConnection(c.get('userId'), PROVIDER);
    return c.body(null, 204);
  });

  app.get('/v1/integrations/resend/emails', async (c) => {
    const store = deps.storeFactory(c.env.DB);
    const userId = c.get('userId');
    const connection = await store.getProviderConnection(userId, PROVIDER);
    if (connection === null) {
      return problem('provider_not_connected');
    }
    const key = requireProviderTokenKey(c.env);
    if (key === null) {
      return problem('internal');
    }
    const apiKey = await decryptSecret(connection, key);
    const emails = await readResend(() => listReceivedEmails(deps.resendFetch, apiKey));
    if (emails === 'rejected') {
      // Only while it still holds the key that failed, so a key pasted meanwhile survives.
      await store.deleteProviderConnectionIfUnchanged(userId, PROVIDER, connection);
      return problem('provider_reauth_required');
    }
    return emails instanceof Response ? emails : c.json({ emails });
  });
}
