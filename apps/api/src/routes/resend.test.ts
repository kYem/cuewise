import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { signedInToken } from '../__fixtures__/api-test-helpers.fixtures';
import { TEST_CODE_VERIFIER } from '../__fixtures__/bounce.fixtures';
import { TEST_PROVIDER_KEY } from '../__fixtures__/notion.fixtures';
import {
  appFor,
  bearer,
  connected,
  consent,
  FakeAuthorizationServer,
  oauthEnv,
  RESEND_CASE,
  read,
  start,
  storedGrant,
} from '../__fixtures__/oauth-server.fixtures';
import { resendEmail } from '../__fixtures__/resend.fixtures';
import { encryptSecret, sha256Base64Url, sha256Hex } from '../crypto-utils';
import { D1SyncStore } from '../d1-store';

describe('Resend connect', () => {
  it('asks for full access with an S256 challenge of its own', async () => {
    const app = appFor(new FakeAuthorizationServer('resend'));
    const { token } = await signedInToken();

    const authorize = await start(app, RESEND_CASE, token);

    expect(authorize.origin + authorize.pathname).toBe('https://api.resend.com/oauth/authorize');
    expect(authorize.searchParams.get('scope')).toBe('full_access');
    expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');
    expect(authorize.searchParams.get('code_challenge')).not.toBe(
      await sha256Base64Url(TEST_CODE_VERIFIER)
    );
  });

  it.each([
    ['a foreign', { iss: 'https://evil.example' }],
    ['no', { iss: '' }],
  ])('refuses a callback with %s issuer before exchanging the code', async (_, extra) => {
    const server = new FakeAuthorizationServer('resend');
    const app = appFor(server);
    const { token } = await signedInToken();

    const returned = await consent(app, server, RESEND_CASE, token, extra);

    expect(returned.searchParams.get('error')).toBe('server_error');
    expect(server.liveRefreshTokens()).toEqual([]);
  });

  it('refuses a grant narrowed to sending access, and revokes it', async () => {
    const server = new FakeAuthorizationServer('resend', { grantedScope: 'emails:send' });
    const app = appFor(server);
    const { token } = await signedInToken();

    const returned = await consent(app, server, RESEND_CASE, token);

    expect(returned.searchParams.get('error')).toBe('insufficient_scope');
    expect(server.liveRefreshTokens()).toEqual([]);
  });

  it('fails closed while the client id is not provisioned', async () => {
    const app = appFor(new FakeAuthorizationServer('resend'));
    const { token } = await signedInToken();
    const query = new URLSearchParams({
      return_uri: 'https://ext.chromiumapp.org/oauth',
      code_challenge: await sha256Base64Url(TEST_CODE_VERIFIER),
    });

    const res = await app.request(
      `/v1/integrations/resend/start?${query}`,
      bearer(token),
      oauthEnv({ RESEND_CLIENT_ID: '' })
    );

    expect(res.status).toBe(500);
  });

  it('no longer takes a pasted API key', async () => {
    const app = appFor(new FakeAuthorizationServer('resend'));
    const { token } = await signedInToken();

    const res = await app.request(
      '/v1/integrations/resend',
      { ...bearer(token), method: 'PUT', body: JSON.stringify({ apiKey: 're_key' }) },
      oauthEnv()
    );

    expect(res.status).toBe(404);
  });
});

describe('GET /v1/integrations/resend/emails', () => {
  it('lists the received emails', async () => {
    const server = new FakeAuthorizationServer('resend', { received: [resendEmail('em_1')] });
    const { app, token } = await connected(RESEND_CASE, server);

    const res = await read(app, RESEND_CASE, token);

    const body = await res.json<{ emails: { id: string }[] }>();
    expect(body.emails.map((email) => email.id)).toEqual(['em_1']);
  });

  it("keeps the released clients' emails list beside the inboxes it read", async () => {
    const server = new FakeAuthorizationServer('resend', { received: [resendEmail('em_1')] });
    const { app, token } = await connected(RESEND_CASE, server);

    const body = await (await read(app, RESEND_CASE, token)).json<Record<string, unknown>>();

    expect(Object.keys(body).sort()).toEqual(['emails', 'inboxes', 'moreInboxes']);
    expect(Array.isArray(body.emails)).toBe(true);
  });

  it('renews a token about to expire before reading with it', async () => {
    const server = new FakeAuthorizationServer('resend', { accessTtlSeconds: 30 });
    const { app, token } = await connected(RESEND_CASE, server);
    const [first] = server.liveRefreshTokens();

    await read(app, RESEND_CASE, token);

    expect(server.refreshCalls).toEqual([first]);
    expect(server.dataCalls).not.toContain(server.issuedAccessTokens[0]);
  });

  it('reads with a token not near expiry without renewing it', async () => {
    const server = new FakeAuthorizationServer('resend');
    const { app, token } = await connected(RESEND_CASE, server);

    await read(app, RESEND_CASE, token);

    expect(server.refreshCalls).toEqual([]);
  });

  it('answers internal and keeps the grant when renewal is refused our client', async () => {
    const server = new FakeAuthorizationServer('resend');
    const { app, token, userId } = await connected(RESEND_CASE, server);
    server.options = { refreshAnswer: { status: 401, body: { error: 'invalid_client' } } };
    server.expireAccessTokens();

    const res = await read(app, RESEND_CASE, token);

    expect(res.status).toBe(500);
    expect((await res.json<{ code: string }>()).code).toBe('internal');
    expect(await storedGrant(userId, RESEND_CASE)).not.toBeNull();
  });

  it('answers upstream_unavailable and keeps the grant when renewal hits an outage', async () => {
    const server = new FakeAuthorizationServer('resend');
    const { app, token, userId } = await connected(RESEND_CASE, server);
    server.options = { refreshAnswer: { status: 503, body: { message: 'down' } } };
    server.expireAccessTokens();

    const res = await read(app, RESEND_CASE, token);

    expect((await res.json<{ code: string }>()).code).toBe('upstream_unavailable');
    expect(await storedGrant(userId, RESEND_CASE)).not.toBeNull();
  });

  it("passes a rate-limited renewal's Retry-After through", async () => {
    const server = new FakeAuthorizationServer('resend');
    const { app, token } = await connected(RESEND_CASE, server);
    server.options = {
      refreshAnswer: {
        status: 429,
        body: { error: 'rate_limit_exceeded' },
        headers: { 'Retry-After': '30' },
      },
    };
    server.expireAccessTokens();

    const res = await read(app, RESEND_CASE, token);

    expect((await res.json<{ retryAfter: number }>()).retryAfter).toBe(30);
  });

  it('keeps the grant through a Resend outage', async () => {
    const server = new FakeAuthorizationServer('resend');
    const { app, token, userId } = await connected(RESEND_CASE, server);
    server.options = { readStatus: 502 };

    const res = await read(app, RESEND_CASE, token);

    expect(res.status).toBe(503);
    expect(await storedGrant(userId, RESEND_CASE)).not.toBeNull();
  });

  it('drops a pasted key from before OAuth and asks to reconnect', async () => {
    const server = new FakeAuthorizationServer('resend');
    const { token, userId } = await signedInToken();
    const store = new D1SyncStore(env.DB);
    const sealed = await encryptSecret('re_legacy_key', TEST_PROVIDER_KEY);
    await store.putProviderGrant(userId, 'resend', {
      ...sealed,
      refreshCiphertext: null,
      refreshIv: null,
      workspace: null,
      tokenFingerprint: await sha256Hex('re_legacy_key'),
    });

    const res = await read(appFor(server), RESEND_CASE, token);

    expect((await res.json<{ code: string }>()).code).toBe('provider_reauth_required');
    expect(server.dataCalls).toEqual([]);
    expect(await storedGrant(userId, RESEND_CASE)).toBeNull();
  });

  it('keeps asking to reconnect after dropping a pasted key', async () => {
    const server = new FakeAuthorizationServer('resend');
    const { token, userId } = await signedInToken();
    const sealed = await encryptSecret('re_legacy_key', TEST_PROVIDER_KEY);
    await new D1SyncStore(env.DB).putProviderGrant(userId, 'resend', {
      ...sealed,
      refreshCiphertext: null,
      refreshIv: null,
      workspace: null,
      tokenFingerprint: await sha256Hex('re_legacy_key'),
    });
    await read(appFor(server), RESEND_CASE, token);

    const res = await read(appFor(server), RESEND_CASE, token);

    expect((await res.json<{ code: string }>()).code).toBe('provider_reauth_required');
  });

  it('answers not connected without a grant', async () => {
    const { token } = await signedInToken();

    const res = await read(appFor(new FakeAuthorizationServer('resend')), RESEND_CASE, token);

    expect((await res.json<{ code: string }>()).code).toBe('provider_not_connected');
  });
});

describe('POST /v1/integrations/resend/threads/act', () => {
  const INBOX = 'support@cuewise.app';

  function act(app: Awaited<ReturnType<typeof connected>>['app'], token: string, body: unknown) {
    return app.request(
      '/v1/integrations/resend/threads/act',
      {
        method: 'POST',
        headers: { ...bearer(token).headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      oauthEnv()
    );
  }

  it('marks a thread read in Resend', async () => {
    const { app, server, token } = await connected(RESEND_CASE);

    const res = await act(app, token, { inbox: INBOX, threadId: 'th_1', action: 'read' });

    expect(res.status).toBe(204);
    expect(server.writes).toEqual([
      {
        method: 'PATCH',
        path: '/inboxes/support%40cuewise.app/threads/th_1',
        body: { read: true },
      },
    ]);
  });

  it("moves a thread to Resend's trash", async () => {
    const { app, server, token } = await connected(RESEND_CASE);

    const res = await act(app, token, { inbox: INBOX, threadId: 'th_1', action: 'trash' });

    expect(res.status).toBe(204);
    expect(server.writes).toEqual([
      { method: 'DELETE', path: '/inboxes/support%40cuewise.app/threads/th_1', body: null },
    ]);
  });

  it('reports a thread Resend cannot find instead of claiming success', async () => {
    const { app, server, token } = await connected(RESEND_CASE);
    server.options = { readStatus: 404 };

    const res = await act(app, token, { inbox: INBOX, threadId: 'th_gone', action: 'trash' });

    expect(res.status).toBe(503);
  });

  it.each([
    ['an unknown action', { inbox: INBOX, threadId: 'th_1', action: 'archive' }],
    ['no inbox', { threadId: 'th_1', action: 'read' }],
    ['an empty thread id', { inbox: INBOX, threadId: '', action: 'read' }],
  ])('refuses %s without calling Resend', async (_, body) => {
    const { app, server, token } = await connected(RESEND_CASE);

    const res = await act(app, token, body);

    expect((await res.json<{ code: string }>()).code).toBe('invalid_request');
    expect(server.writes).toEqual([]);
  });

  it('answers not connected without a grant', async () => {
    const { token } = await signedInToken();

    const res = await act(appFor(new FakeAuthorizationServer('resend')), token, {
      inbox: INBOX,
      threadId: 'th_1',
      action: 'read',
    });

    expect((await res.json<{ code: string }>()).code).toBe('provider_not_connected');
  });
});
