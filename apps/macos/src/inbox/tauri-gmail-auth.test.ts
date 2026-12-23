import { GmailAuthRequiredError, GmailConsentDeclinedError } from '@cuewise/app';
import { describe, expect, it, vi } from 'vitest';
import { OAuthCancelledError } from '../platform/oauth-driver';
import {
  fakeKeychain,
  fakeLoopback,
  fakeTokenEndpoint,
  REDIRECT_URI,
  REFRESH_TOKEN_KEY,
  tauriGmailAuth,
  waitingLoopback,
} from './__fixtures__/tauri-gmail-auth.fixtures';

describe('Gmail sign-in on the Mac', () => {
  it('asks Google for read-only Gmail metadata with PKCE and a refresh token', async () => {
    const { auth, loopback } = tauriGmailAuth();

    await auth.token(true);

    const params = loopback.startUrls[0]?.searchParams;
    expect(params?.get('scope')).toBe('https://www.googleapis.com/auth/gmail.metadata');
    expect(params?.get('code_challenge_method')).toBe('S256');
    expect(params?.get('redirect_uri')).toBe(REDIRECT_URI);
    expect(params?.get('access_type')).toBe('offline');
  });

  it('exchanges the code with its verifier for the same redirect URI', async () => {
    const { auth, tokens } = tauriGmailAuth();

    await auth.token(true);

    const form = tokens.forms()[0];
    expect(form?.get('code')).toBe('code-1');
    expect(form?.get('code_verifier')).toMatch(/^[\w-]{43}$/);
    expect(form?.get('redirect_uri')).toBe(REDIRECT_URI);
  });

  it('keeps the refresh token in the Keychain', async () => {
    const { auth, keychain } = tauriGmailAuth();

    await expect(auth.token(true)).resolves.toBe('access-1');

    expect(keychain.store.get(REFRESH_TOKEN_KEY)).toBe('refresh-new');
  });

  it('keeps no token when the Keychain refuses to save the grant', async () => {
    const { auth } = tauriGmailAuth({ keychain: fakeKeychain({}, { refuseSave: true }) });

    await expect(auth.token(true)).rejects.toThrow('Keychain');
    await expect(auth.token(false)).rejects.toBeInstanceOf(GmailAuthRequiredError);
  });

  it('reports a refused code exchange as a failure, not a decline', async () => {
    const { auth } = tauriGmailAuth({
      tokens: fakeTokenEndpoint({ status: 400, body: { error: 'invalid_request' } }),
    });

    await expect(auth.token(true)).rejects.toThrow(
      'Google refused the sign-in code: invalid_request'
    );
  });

  it('reports a Google error other than a "no" as a failure', async () => {
    const { auth } = tauriGmailAuth({ loopback: fakeLoopback({ error: 'server_error' }) });

    await expect(auth.token(true)).rejects.toThrow('Google sign-in failed: server_error');
  });

  it('rejects a callback with another state', async () => {
    const { auth } = tauriGmailAuth({ loopback: fakeLoopback({ state: 'forged', code: 'c' }) });

    await expect(auth.token(true)).rejects.toThrow('different state');
  });

  it('reads a "no" at Google as declined', async () => {
    const { auth } = tauriGmailAuth({ loopback: fakeLoopback({ error: 'access_denied' }) });

    await expect(auth.token(true)).rejects.toBeInstanceOf(GmailConsentDeclinedError);
  });

  it('reads an unticked Gmail box as declined', async () => {
    const { auth } = tauriGmailAuth({ loopback: fakeLoopback({ code: 'c', scope: 'openid' }) });

    await expect(auth.token(true)).rejects.toBeInstanceOf(GmailConsentDeclinedError);
  });

  it('reads a sign-in cancelled from the app as declined', async () => {
    const { auth } = tauriGmailAuth({ loopback: fakeLoopback(new OAuthCancelledError()) });

    await expect(auth.token(true)).rejects.toBeInstanceOf(GmailConsentDeclinedError);
  });

  it('cancels a sign-in waiting on the browser', async () => {
    const { auth, loopback } = tauriGmailAuth({ loopback: waitingLoopback() });
    const flow = auth.token(true);
    await vi.waitFor(() => expect(loopback.startUrls).toHaveLength(1));

    auth.cancel?.();

    await expect(flow).rejects.toBeInstanceOf(GmailConsentDeclinedError);
  });

  it('opens no browser when cancelled while the saved sign-in is checked', async () => {
    let answer: (secret: string | null) => void = () => {};
    const keychain = fakeKeychain();
    keychain.get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { auth, loopback } = tauriGmailAuth({ keychain, loopback: waitingLoopback() });
    const flow = auth.token(true);

    auth.cancel?.();
    answer(null);

    await expect(flow).rejects.toBeInstanceOf(GmailConsentDeclinedError);
    expect(loopback.startUrls).toHaveLength(0);
  });

  it('finishes connecting when cancelled after Google sent the user back', async () => {
    const { auth } = tauriGmailAuth();

    await expect(auth.token(true, () => auth.cancel?.())).resolves.toBe('access-1');
  });

  it('ignores cancel when no sign-in is waiting', () => {
    const { auth, loopback } = tauriGmailAuth();

    auth.cancel?.();

    expect(loopback.loopback.cancel).not.toHaveBeenCalled();
  });
});

describe('Gmail tokens on the Mac', () => {
  it('needs the user when no grant is stored, without opening the browser', async () => {
    const { auth, loopback } = tauriGmailAuth();

    await expect(auth.token(false)).rejects.toBeInstanceOf(GmailAuthRequiredError);
    expect(loopback.startUrls).toHaveLength(0);
  });

  it('refreshes from the Keychain without opening the browser', async () => {
    const { auth, loopback, tokens } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
    });

    await expect(auth.token(false)).resolves.toBe('access-1');
    expect(tokens.forms()[0]?.get('refresh_token')).toBe('refresh-old');
    expect(loopback.startUrls).toHaveLength(0);
  });

  it('reuses the access token until it nears expiry', async () => {
    let clock = 0;
    const { auth, tokens } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
      now: () => clock,
    });
    await auth.token(false);

    clock = 30 * 60_000;
    await auth.token(false);
    clock = 59 * 60_000 + 1;
    await auth.token(false);

    expect(tokens.fetchFn).toHaveBeenCalledTimes(2);
  });

  it('drops a grant Google no longer honours', async () => {
    const { auth, keychain } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
      tokens: fakeTokenEndpoint({ status: 400, body: { error: 'invalid_grant' } }),
    });

    await expect(auth.token(false)).rejects.toBeInstanceOf(GmailAuthRequiredError);
    expect(keychain.store.has(REFRESH_TOKEN_KEY)).toBe(false);
  });

  it('signs in again from a click after Google dropped the grant', async () => {
    const { auth, loopback } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
      tokens: fakeTokenEndpoint({ status: 400, body: { error: 'invalid_grant' } }),
    });

    await expect(auth.token(true)).resolves.toBe('access-1');
    expect(loopback.startUrls).toHaveLength(1);
  });

  it('keeps the grant through a passing Google outage', async () => {
    const { auth, keychain } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
      tokens: fakeTokenEndpoint({ status: 503, body: {} }),
    });

    await expect(auth.token(false)).rejects.toThrow('503');
    expect(keychain.store.get(REFRESH_TOKEN_KEY)).toBe('refresh-old');
  });

  it('does not open the browser from a click during a Google outage', async () => {
    const { auth, loopback } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
      tokens: fakeTokenEndpoint({ status: 503, body: {} }),
    });

    await expect(auth.token(true)).rejects.toThrow('503');
    expect(loopback.startUrls).toHaveLength(0);
  });

  it('mints a fresh token after forgetting the cached one', async () => {
    const { auth } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
    });
    const first = await auth.token(false);

    await auth.forget(first);

    await expect(auth.token(false)).resolves.toBe('access-2');
  });

  it('deletes the Keychain grant when cleared', async () => {
    const { auth, keychain } = tauriGmailAuth({
      keychain: fakeKeychain({ [REFRESH_TOKEN_KEY]: 'refresh-old' }),
    });

    await auth.clear?.();

    expect(keychain.store.has(REFRESH_TOKEN_KEY)).toBe(false);
  });
});
