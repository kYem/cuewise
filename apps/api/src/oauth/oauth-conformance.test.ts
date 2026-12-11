import { env } from 'cloudflare:test';
import { DAY_IN_MS } from '@cuewise/shared';
import { describe, expect, it } from 'vitest';
import { signedInToken } from '../__fixtures__/api-test-helpers.fixtures';
import { requireHeader } from '../__fixtures__/bounce.fixtures';
import {
  appFor,
  bearer,
  CASES,
  claim,
  connected,
  consent,
  FakeAuthorizationServer,
  oauthEnv,
  read,
  start,
  storedGrant,
} from '../__fixtures__/oauth-server.fixtures';
import { D1SyncStore } from '../d1-store';
import { oauthProviders } from '../integrations';
import { createNotionClient } from '../notion-client';
import { revokeExpiredParkedGrants } from './grant-lifecycle';

describe.each(CASES)('$id OAuth conformance', (p) => {
  it('connects, then reads with the granted token', async () => {
    const { app, server, token } = await connected(p);

    const res = await read(app, p, token);

    expect(res.status).toBe(200);
    expect(server.dataCalls.length).toBeGreaterThan(0);
  });

  it('sends a PKCE challenge upstream exactly when the provider takes one', async () => {
    const app = appFor(new FakeAuthorizationServer(p.id));
    const { token } = await signedInToken();

    const authorize = await start(app, p, token);

    expect(authorize.searchParams.has('code_challenge')).toBe(p.upstreamPkce);
  });

  it('returns the user to the app when they deny consent', async () => {
    const server = new FakeAuthorizationServer(p.id);
    const app = appFor(server);
    const { token } = await signedInToken();
    const authorize = await start(app, p, token);
    const query = new URLSearchParams({
      error: 'access_denied',
      state: authorize.searchParams.get('state') ?? '',
      ...(p.issuer === null ? {} : { iss: p.issuer }),
    });

    const res = await app.request(`/v1/integrations/${p.id}/callback?${query}`, {}, oauthEnv());

    expect(new URL(requireHeader(res, 'Location')).searchParams.get('error')).toBe('access_denied');
  });

  it('refuses a claim with the wrong verifier and revokes the parked grant', async () => {
    const server = new FakeAuthorizationServer(p.id);
    const app = appFor(server);
    const { token, userId } = await signedInToken();
    const returned = await consent(app, server, p, token);

    const res = await claim(app, p, token, returned.searchParams.get('code') ?? '', 'b'.repeat(43));

    expect((await res.json<{ code: string }>()).code).toBe('provider_claim_invalid');
    expect(server.liveRefreshTokens()).toEqual([]);
    expect(await storedGrant(userId, p)).toBeNull();
  });

  it('renews an expired token and stores the rotated refresh token', async () => {
    const { app, server, token, userId } = await connected(p);
    const before = (await storedGrant(userId, p))?.tokenFingerprint;
    server.expireAccessTokens();

    const res = await read(app, p, token);

    expect(res.status).toBe(200);
    expect(server.refreshCalls).toHaveLength(1);
    expect((await storedGrant(userId, p))?.tokenFingerprint).not.toBe(before);
    expect(server.liveRefreshTokens()).toHaveLength(1);
  });

  it('keeps renewing with the refresh token a reply did not replace', async () => {
    const server = new FakeAuthorizationServer(p.id);
    const { app, token } = await connected(p, server);
    const [first] = server.liveRefreshTokens();
    server.options = { refreshOmitsRefreshToken: true };
    server.expireAccessTokens();
    await read(app, p, token);
    server.expireAccessTokens();

    const res = await read(app, p, token);

    expect(res.status).toBe(200);
    expect(server.refreshCalls).toEqual([first, first]);
  });

  it('asks for a reconnect when the provider refuses the refresh', async () => {
    const { app, server, token, userId } = await connected(p);
    server.revokeEveryGrant();

    const res = await read(app, p, token);

    expect((await res.json<{ code: string }>()).code).toBe('provider_reauth_required');
    expect(await storedGrant(userId, p)).toBeNull();
  });

  it('keeps asking for a reconnect after the refused grant is dropped', async () => {
    const { app, server, token } = await connected(p);
    server.revokeEveryGrant();
    await read(app, p, token);

    const res = await read(app, p, token);

    expect((await res.json<{ code: string }>()).code).toBe('provider_reauth_required');
  });

  it('reads again once the user reconnects after a refusal', async () => {
    const { app, server, token } = await connected(p);
    server.revokeEveryGrant();
    await read(app, p, token);
    const returned = await consent(app, server, p, token);
    await claim(app, p, token, returned.searchParams.get('code') ?? '');

    const res = await read(app, p, token);

    expect(res.status).toBe(200);
  });

  it('stops asking for a reconnect once the user disconnects', async () => {
    const { app, server, token } = await connected(p);
    server.revokeEveryGrant();
    await read(app, p, token);
    await app.request(
      `/v1/integrations/${p.id}`,
      { ...bearer(token), method: 'DELETE' },
      oauthEnv()
    );

    const res = await read(app, p, token);

    expect((await res.json<{ code: string }>()).code).toBe('provider_not_connected');
  });

  it('renews once when two reads find the token expired together', async () => {
    const { app, server, token, userId } = await connected(p);
    server.expireAccessTokens();

    const answers = await Promise.all([read(app, p, token), read(app, p, token)]);

    expect(server.refreshCalls).toHaveLength(1);
    expect(answers.map((res) => res.status)).toContain(200);
    expect(await storedGrant(userId, p)).not.toBeNull();
  });

  it('revokes the grant upstream on disconnect, with the token that ends it', async () => {
    const { app, server, token } = await connected(p);
    const [refreshToken] = server.liveRefreshTokens();
    const [accessToken] = server.issuedAccessTokens;

    const res = await app.request(
      `/v1/integrations/${p.id}`,
      { ...bearer(token), method: 'DELETE' },
      oauthEnv()
    );

    expect(res.status).toBe(204);
    expect(server.liveRefreshTokens()).toEqual([]);
    expect(server.revoked).toEqual([p.revokesWith === 'refresh' ? refreshToken : accessToken]);
  });

  it('revokes the grant a reconnect displaced', async () => {
    const { app, server, token } = await connected(p);

    const returned = await consent(app, server, p, token);
    await claim(app, p, token, returned.searchParams.get('code') ?? '');

    expect(server.revoked).toHaveLength(1);
    expect(server.liveRefreshTokens()).toHaveLength(1);
  });

  it('revokes the grant when the account is deleted', async () => {
    const { app, server, token } = await connected(p);

    await app.request('/v1/account', { ...bearer(token), method: 'DELETE' }, oauthEnv());

    expect(server.liveRefreshTokens()).toEqual([]);
  });

  it('revokes a grant parked past its claim window', async () => {
    const server = new FakeAuthorizationServer(p.id);
    const app = appFor(server);
    const { token } = await signedInToken();
    await consent(app, server, p, token);
    const providers = oauthProviders({
      resendFetch: server.fetch,
      notionClientFactory: (e) => createNotionClient(e, server.fetch as typeof fetch),
    });

    const sweep = await revokeExpiredParkedGrants(
      new D1SyncStore(env.DB),
      providers.filter((provider) => provider.id === p.id),
      oauthEnv(),
      Date.now() + DAY_IN_MS
    );

    expect(sweep.revoked).toBeGreaterThan(0);
    expect(server.liveRefreshTokens()).toEqual([]);
  });
});
