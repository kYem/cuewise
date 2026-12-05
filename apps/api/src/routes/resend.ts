import { logger } from '@cuewise/shared';
import type { Hono } from 'hono';
import type { AuthVars } from '../auth-middleware';
import { decryptSecret, encryptSecret, isSecretKey, sha256Hex } from '../crypto-utils';
import type { Env } from '../env';
import { parseJsonBody } from '../http';
import type { AppDepsResolved } from '../index';
import { problem } from '../problem-details';
import { listReceivedEmails, ResendKeyRejectedError } from '../resend-client';

const PROVIDER = 'resend';
const MAX_API_KEY_BYTES = 256;

function providerTokenKey(env: Env): string | null {
  if (!isSecretKey(env.PROVIDER_TOKEN_KEY)) {
    logger.error('PROVIDER_TOKEN_KEY is missing or does not decode to 32 bytes');
    return null;
  }
  return env.PROVIDER_TOKEN_KEY;
}

type ResendRead<T> = { ok: T } | { failure: Response };

/** Reads Resend, answering a refused key or an outage as the problem the client sees. */
async function readResend<T>(
  read: () => Promise<T>,
  onRejected: () => Promise<Response>
): Promise<ResendRead<T>> {
  try {
    return { ok: await read() };
  } catch (error) {
    if (error instanceof ResendKeyRejectedError) {
      return { failure: await onRejected() };
    }
    logger.warn('Resend could not be read', { reason: (error as Error).name });
    return { failure: problem('upstream_unavailable', { detail: 'Please retry.' }) };
  }
}

function apiKeyFrom(body: unknown): string | null {
  const apiKey = (body as { apiKey?: unknown } | null)?.apiKey;
  if (typeof apiKey !== 'string') {
    return null;
  }
  const trimmed = apiKey.trim();
  return trimmed !== '' && new TextEncoder().encode(trimmed).length <= MAX_API_KEY_BYTES
    ? trimmed
    : null;
}

export function registerResendRoutes(
  app: Hono<{ Bindings: Env } & AuthVars>,
  deps: AppDepsResolved
): void {
  app.get('/v1/integrations/resend', async (c) => {
    const connection = await deps
      .storeFactory(c.env.DB)
      .getProviderConnection(c.get('userId'), PROVIDER);
    if (connection === null) {
      return problem('provider_not_connected');
    }
    return c.json({ connected: true });
  });

  // PUT, so the key rides the body: invocation logs record the URL and headers.
  app.put('/v1/integrations/resend', async (c) => {
    const body = await parseJsonBody(c);
    if (body instanceof Response) {
      return body;
    }
    const apiKey = apiKeyFrom(body);
    if (apiKey === null) {
      return problem('invalid_request', {
        errors: [
          {
            pointer: '/apiKey',
            detail: `required non-empty string of at most ${MAX_API_KEY_BYTES} bytes`,
          },
        ],
      });
    }
    const key = providerTokenKey(c.env);
    if (key === null) {
      return problem('internal');
    }
    const checked = await readResend(
      () => listReceivedEmails(deps.resendFetch, apiKey, 1),
      async () =>
        problem('provider_key_invalid', {
          detail: 'Resend refused that key. It needs full access to read received mail.',
        })
    );
    if ('failure' in checked) {
      return checked.failure;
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
    const key = providerTokenKey(c.env);
    if (key === null) {
      return problem('internal');
    }
    const apiKey = await decryptSecret(connection, key);
    const read = await readResend(
      () => listReceivedEmails(deps.resendFetch, apiKey),
      async () => {
        // Only while it still holds the key that failed, so a key pasted meanwhile survives.
        await store.deleteProviderConnectionIfUnchanged(userId, PROVIDER, connection);
        return problem('provider_reauth_required');
      }
    );
    return 'failure' in read ? read.failure : c.json({ emails: read.ok });
  });
}
