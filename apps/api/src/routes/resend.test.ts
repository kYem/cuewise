import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { signedInToken } from '../__fixtures__/api-test-helpers.fixtures';
import {
  putResendKey,
  resendAnswering,
  resendApp,
  resendEmail,
  resendRequest,
  TEST_RESEND_KEY,
} from '../__fixtures__/resend.fixtures';
import { D1SyncStore } from '../d1-store';

const EMAILS = '/v1/integrations/resend/emails';
const CONNECTION = '/v1/integrations/resend';

async function storedKey(userId: string) {
  return new D1SyncStore(env.DB).getProviderConnection(userId, 'resend');
}

describe('PUT /v1/integrations/resend', () => {
  it('stores a key Resend accepts, sealed', async () => {
    const { token, userId } = await signedInToken();

    const res = await putResendKey(resendApp(resendAnswering(200)), token);

    expect(res.status).toBe(204);
    const stored = await storedKey(userId);
    expect(stored?.ciphertext).toBeTruthy();
    expect(stored?.ciphertext).not.toContain(TEST_RESEND_KEY);
  });

  it('refuses a key Resend rejects, storing nothing', async () => {
    const { token, userId } = await signedInToken();

    const res = await putResendKey(resendApp(resendAnswering(401)), token);

    expect(res.status).toBe(422);
    expect((await res.json<{ code: string }>()).code).toBe('provider_key_invalid');
    expect(await storedKey(userId)).toBeNull();
  });

  it('answers 503 when Resend cannot check the key', async () => {
    const { token } = await signedInToken();

    const res = await putResendKey(resendApp(resendAnswering(500, 'down')), token);

    expect(res.status).toBe(503);
  });

  it('refuses a body without a key', async () => {
    const { token } = await signedInToken();

    const res = await putResendKey(resendApp(resendAnswering(200)), token, { apiKey: '  ' });

    expect(res.status).toBe(400);
  });
});

describe('GET /v1/integrations/resend', () => {
  it('says not connected before a key is stored', async () => {
    const { token } = await signedInToken();

    const res = await resendRequest(resendApp(resendAnswering(200)), token, CONNECTION);

    expect((await res.json<{ code: string }>()).code).toBe('provider_not_connected');
  });

  it('says connected once a key is stored', async () => {
    const { token } = await signedInToken();
    const app = resendApp(resendAnswering(200));
    await putResendKey(app, token);

    const res = await resendRequest(app, token, CONNECTION);

    expect(await res.json()).toEqual({ connected: true });
  });
});

describe('DELETE /v1/integrations/resend', () => {
  it('forgets the stored key', async () => {
    const { token, userId } = await signedInToken();
    const app = resendApp(resendAnswering(200));
    await putResendKey(app, token);

    const res = await resendRequest(app, token, CONNECTION, 'DELETE');

    expect(res.status).toBe(204);
    expect(await storedKey(userId)).toBeNull();
  });
});

describe('GET /v1/integrations/resend/emails', () => {
  it('lists received emails read with the stored key', async () => {
    const { token } = await signedInToken();
    const fetchFn = resendAnswering(200, { data: [resendEmail('em_1')] });
    const app = resendApp(fetchFn);
    await putResendKey(app, token);

    const res = await resendRequest(app, token, EMAILS);

    const body = await res.json<{ emails: { id: string }[] }>();
    expect(body.emails.map((email) => email.id)).toEqual(['em_1']);
    const [, init] = fetchFn.mock.calls.at(-1) ?? [];
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${TEST_RESEND_KEY}`);
  });

  it('answers not connected without a stored key', async () => {
    const { token } = await signedInToken();

    const res = await resendRequest(resendApp(resendAnswering(200)), token, EMAILS);

    expect(res.status).toBe(404);
  });

  it('drops a key Resend stops accepting and asks to reconnect', async () => {
    const { token, userId } = await signedInToken();
    await putResendKey(resendApp(resendAnswering(200)), token);

    const res = await resendRequest(resendApp(resendAnswering(401)), token, EMAILS);

    expect(res.status).toBe(409);
    expect((await res.json<{ code: string }>()).code).toBe('provider_reauth_required');
    expect(await storedKey(userId)).toBeNull();
  });

  it('keeps the key through a Resend outage', async () => {
    const { token, userId } = await signedInToken();
    await putResendKey(resendApp(resendAnswering(200)), token);

    const res = await resendRequest(resendApp(resendAnswering(502, 'down')), token, EMAILS);

    expect(res.status).toBe(503);
    expect(await storedKey(userId)).not.toBeNull();
  });
});
