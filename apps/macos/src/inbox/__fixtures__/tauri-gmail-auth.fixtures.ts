import { GMAIL_METADATA_SCOPE } from '@cuewise/app';
import { vi } from 'vitest';
import type { SecretStore } from '../../platform/keychain';
import type { LoopbackOAuth } from '../../platform/loopback-oauth';
import { OAuthCancelledError } from '../../platform/oauth-driver';
import { createTauriGmailAuth } from '../tauri-gmail-auth';

export const REDIRECT_URI = 'http://127.0.0.1:52100';
export const REFRESH_TOKEN_KEY = 'gmail-refresh-token';

/** `refuseSave` stands in for a denied Keychain prompt or a locked keychain. */
export function fakeKeychain(
  entries: Record<string, string> = {},
  { refuseSave = false }: { refuseSave?: boolean } = {}
) {
  const store = new Map(Object.entries(entries));
  return {
    store,
    get: vi.fn<SecretStore['get']>(async (name) => store.get(name) ?? null),
    set: vi.fn<SecretStore['set']>(async (name, secret) => {
      if (refuseSave) {
        throw { kind: 'keychain', message: 'User interaction is not allowed.' };
      }
      store.set(name, secret);
    }),
    delete: vi.fn<SecretStore['delete']>(async (name) => {
      store.delete(name);
    }),
  };
}

type Callback = Record<string, string> | Error;

/** Echoes the start URL's state into the callback unless `callback` sets its own. */
export function fakeLoopback(callback: Callback = { code: 'code-1', scope: GMAIL_METADATA_SCOPE }) {
  const startUrls: URL[] = [];
  const loopback = {
    async authorize(buildStartUrl: (redirectUri: string) => string) {
      const url = new URL(buildStartUrl(REDIRECT_URI));
      startUrls.push(url);
      if (callback instanceof Error) {
        throw callback;
      }
      return new URLSearchParams({ state: url.searchParams.get('state') ?? '', ...callback });
    },
    cancel: vi.fn<LoopbackOAuth['cancel']>(),
  } satisfies LoopbackOAuth;
  return { loopback, startUrls };
}

/** Waits on the browser until `cancel`; like the real adapter, the signal only stops it opening. */
export function waitingLoopback() {
  const startUrls: URL[] = [];
  let release: () => void = () => {};
  const loopback = {
    async authorize(buildStartUrl: (redirectUri: string) => string, signal?: AbortSignal) {
      if (signal?.aborted) {
        throw new OAuthCancelledError();
      }
      startUrls.push(new URL(buildStartUrl(REDIRECT_URI)));
      return new Promise<URLSearchParams>((_, reject) => {
        release = () => reject(new OAuthCancelledError());
      });
    },
    cancel: vi.fn<LoopbackOAuth['cancel']>(() => release()),
  } satisfies LoopbackOAuth;
  return { loopback, startUrls };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** Google's token endpoint: `answers` are served in order, then every call gets a fresh token. */
export function fakeTokenEndpoint(...answers: Array<{ status: number; body: unknown }>) {
  let minted = 0;
  const fetchFn = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => {
    const answer = answers.shift();
    if (answer !== undefined) {
      return json(answer.body, answer.status);
    }
    minted += 1;
    return json({
      access_token: `access-${minted}`,
      expires_in: 3600,
      refresh_token: 'refresh-new',
    });
  });
  const forms = () =>
    fetchFn.mock.calls.map(([, init]) => new URLSearchParams(String(init?.body ?? '')));
  return { fetchFn, forms };
}

export function tauriGmailAuth(
  options: {
    keychain?: ReturnType<typeof fakeKeychain>;
    loopback?: ReturnType<typeof fakeLoopback> | ReturnType<typeof waitingLoopback>;
    tokens?: ReturnType<typeof fakeTokenEndpoint>;
    now?: () => number;
  } = {}
) {
  const keychain = options.keychain ?? fakeKeychain();
  const loopback = options.loopback ?? fakeLoopback();
  const tokens = options.tokens ?? fakeTokenEndpoint();
  const auth = createTauriGmailAuth({
    clientId: 'client-1.apps.googleusercontent.com',
    clientSecret: 'desktop-secret',
    loopback: loopback.loopback,
    keychain,
    fetchFn: tokens.fetchFn,
    now: options.now,
  });
  return { auth, keychain, loopback, tokens };
}
