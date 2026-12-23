import {
  computeCodeChallenge,
  GMAIL_METADATA_SCOPE,
  type GmailAuth,
  GmailAuthRequiredError,
  GmailConsentDeclinedError,
  generateCodeVerifier,
} from '@cuewise/app';
import { z } from 'zod/mini';
import type { SecretStore } from '../platform/keychain';
import type { LoopbackOAuth } from '../platform/loopback-oauth';
import { OAuthCancelledError } from '../platform/oauth-driver';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REFRESH_TOKEN_KEY = 'gmail-refresh-token';
const REQUEST_TIMEOUT_MS = 15_000;
const EXPIRY_MARGIN_MS = 60_000;

const tokenSchema = z.looseObject({
  access_token: z.string(),
  expires_in: z.number(),
  refresh_token: z.optional(z.string()),
  scope: z.optional(z.string()),
});
const tokenErrorSchema = z.looseObject({ error: z.optional(z.string()) });
type TokenResult = { ok: true; token: z.infer<typeof tokenSchema> } | { ok: false; error: string };

export interface TauriGmailAuthDeps {
  /** A Google "Desktop app" OAuth client. Google treats its secret as public. */
  clientId: string;
  clientSecret: string;
  loopback: LoopbackOAuth;
  keychain: SecretStore;
  fetchFn: typeof fetch;
  now?: () => number;
}

/** Gmail tokens for the Mac app: loopback sign-in with PKCE, refresh token in the Keychain. */
export function createTauriGmailAuth(deps: TauriGmailAuthDeps): GmailAuth {
  const now = deps.now ?? Date.now;
  let cached: { token: string; expiresAt: number } | null = null;
  let pending: AbortController | null = null;

  async function requestToken(params: Record<string, string>): Promise<TokenResult> {
    const response = await deps.fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: deps.clientId,
        client_secret: deps.clientSecret,
        ...params,
      }).toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const parsed = tokenErrorSchema.safeParse(body);
      return {
        ok: false,
        error: (parsed.success ? parsed.data.error : undefined) ?? `${response.status}`,
      };
    }
    const token = tokenSchema.parse(body);
    cached = { token: token.access_token, expiresAt: now() + token.expires_in * 1000 };
    return { ok: true, token };
  }

  /** `null` when Google no longer honours the stored grant. */
  async function refresh(refreshToken: string): Promise<string | null> {
    const result = await requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
    if (result.ok) {
      return result.token.access_token;
    }
    if (result.error === 'invalid_grant') {
      await deps.keychain.delete(REFRESH_TOKEN_KEY);
      return null;
    }
    throw new Error(`Google refused to refresh the Gmail token: ${result.error}`);
  }

  /** A cached or refreshed token, or `null` when only the user can grant one. */
  async function silentToken(): Promise<string | null> {
    if (cached !== null && cached.expiresAt - EXPIRY_MARGIN_MS > now()) {
      return cached.token;
    }
    const stored = await deps.keychain.get(REFRESH_TOKEN_KEY);
    return stored === null ? null : refresh(stored);
  }

  async function signIn(signal: AbortSignal, onApproved?: () => void): Promise<string> {
    if (signal.aborted) {
      throw new GmailConsentDeclinedError('Sign-in cancelled');
    }
    const verifier = generateCodeVerifier();
    const challenge = await computeCodeChallenge(verifier);
    const state = generateCodeVerifier();
    let redirectUri = '';
    let callback: URLSearchParams;
    try {
      callback = await deps.loopback.authorize((uri) => {
        redirectUri = uri;
        const url = new URL(AUTH_URL);
        url.search = new URLSearchParams({
          client_id: deps.clientId,
          redirect_uri: uri,
          response_type: 'code',
          scope: GMAIL_METADATA_SCOPE,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          state,
          access_type: 'offline',
          // Without consent Google skips the refresh token on a second sign-in.
          prompt: 'consent',
        }).toString();
        return url.toString();
      }, signal);
    } catch (error) {
      if (error instanceof OAuthCancelledError) {
        throw new GmailConsentDeclinedError('Sign-in cancelled');
      }
      throw error;
    }
    pending = null;
    onApproved?.();
    if (callback.get('state') !== state) {
      throw new Error('Google sign-in came back with a different state');
    }
    const error = callback.get('error');
    if (error === 'access_denied') {
      throw new GmailConsentDeclinedError(error);
    }
    const code = callback.get('code');
    if (error !== null || code === null) {
      throw new Error(`Google sign-in failed: ${error ?? 'no code'}`);
    }
    if (!(callback.get('scope') ?? '').split(' ').includes(GMAIL_METADATA_SCOPE)) {
      throw new GmailConsentDeclinedError('Gmail access was left unticked');
    }
    const result = await requestToken({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri,
    });
    if (!result.ok) {
      throw new Error(`Google refused the sign-in code: ${result.error}`);
    }
    if (result.token.refresh_token !== undefined) {
      await deps.keychain.set(REFRESH_TOKEN_KEY, result.token.refresh_token).catch((cause) => {
        cached = null;
        throw new Error('Could not save the Gmail sign-in to the Keychain', { cause });
      });
    }
    return result.token.access_token;
  }

  return {
    requestAccess: async () => true,
    async token(interactive, onApproved) {
      if (!interactive) {
        const silent = await silentToken();
        if (silent === null) {
          throw new GmailAuthRequiredError('No Gmail grant on this Mac');
        }
        return silent;
      }
      const attempt = new AbortController();
      pending = attempt;
      try {
        return (await silentToken()) ?? (await signIn(attempt.signal, onApproved));
      } finally {
        if (pending === attempt) {
          pending = null;
        }
      }
    },
    async forget(token) {
      if (cached?.token === token) {
        cached = null;
      }
    },
    async clear() {
      cached = null;
      await deps.keychain.delete(REFRESH_TOKEN_KEY);
    },
    cancel() {
      if (pending === null) {
        return;
      }
      pending.abort();
      deps.loopback.cancel();
    },
  };
}
