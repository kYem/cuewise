import { ERROR_CODE_RE } from '../http';
import type { OAuthTokenClient, ProviderGrant, ProviderTokens } from './provider';
import {
  ProviderAuthError,
  ProviderConfigError,
  ProviderUnavailableError,
  retryAfterOf,
} from './provider-errors';

const REQUEST_TIMEOUT_MS = 15_000;

export type OAuthFetch = (url: string, init: RequestInit) => Promise<Response>;

/** A provider whose token and revocation endpoints follow RFC 6749 §4.1.3/§6 and RFC 7009. */
export interface StandardTokenEndpoints {
  readonly label: string;
  readonly tokenUrl: string;
  readonly revocationUrl: string;
  readonly clientId: string;
  readonly clientSecret: string;
  /** Must equal the redirect_uri the authorize URL carried. */
  readonly redirectUri: string;
  /** The token that ends the whole grant at this provider's revocation endpoint. */
  readonly revokeWith: 'access_token' | 'refresh_token';
  /** A display label for the account, read from the token response when the provider names one. */
  workspaceOf?(body: Record<string, unknown>): string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

// Classifies by status and a regex-bounded error code, never free text: no message here may carry
// the code, a token or the client secret, since these reach the logger.
function classify(label: string, status: number, body: unknown, retryAfter: number | null): Error {
  const raw = asRecord(body)?.error;
  const code =
    typeof raw === 'string' ? (ERROR_CODE_RE.test(raw) ? raw : 'unrecognised') : 'no code';
  // RFC 6749 §5.2: a bad grant is a 400 invalid_grant, so a 401 can only refuse our credentials.
  if (code === 'invalid_client' || code === 'unauthorized_client' || status === 401) {
    return new ProviderConfigError(`${label} rejected our client (${status}, ${code})`);
  }
  if (code === 'invalid_grant') {
    return new ProviderAuthError(`${label} grant is unusable (${status}, ${code})`);
  }
  if (status >= 400 && status < 500 && status !== 429) {
    return new ProviderConfigError(`${label} rejected our request (${status}, ${code})`);
  }
  return new ProviderUnavailableError(`${label} answered ${status} (${code})`, {
    status,
    retryAfter,
  });
}

export function createStandardTokenClient(
  endpoints: StandardTokenEndpoints,
  fetchFn: OAuthFetch
): OAuthTokenClient {
  const { label } = endpoints;
  const authorization = `Basic ${btoa(`${endpoints.clientId}:${endpoints.clientSecret}`)}`;

  async function post(url: string, params: Record<string, string>): Promise<Response> {
    try {
      return await fetchFn(url, {
        method: 'POST',
        headers: {
          Authorization: authorization,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams(params).toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      // error.name separates a timeout from a network fault; neither carries a secret.
      const name = error instanceof Error ? error.name : 'unknown';
      throw new ProviderUnavailableError(`${label} request did not complete (${name})`);
    }
  }

  async function token(params: Record<string, string>): Promise<ProviderGrant> {
    const response = await post(endpoints.tokenUrl, params);
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw classify(label, response.status, body, retryAfterOf(response));
    }
    const record = asRecord(body) ?? {};
    const accessToken = record.access_token;
    if (typeof accessToken !== 'string' || accessToken === '') {
      throw new ProviderUnavailableError(`${label} returned no access token`, { status: 200 });
    }
    const refreshToken = record.refresh_token;
    const scope = record.scope;
    return {
      accessToken,
      refreshToken: typeof refreshToken === 'string' && refreshToken !== '' ? refreshToken : null,
      workspace: endpoints.workspaceOf?.(record) ?? null,
      scope: typeof scope === 'string' ? scope : null,
    };
  }

  return {
    exchangeCode(code, codeVerifier) {
      return token({
        grant_type: 'authorization_code',
        code,
        redirect_uri: endpoints.redirectUri,
        ...(codeVerifier === null ? {} : { code_verifier: codeVerifier }),
      });
    },

    refreshGrant(refreshToken) {
      return token({ grant_type: 'refresh_token', refresh_token: refreshToken });
    },

    async revokeGrant(tokens: ProviderTokens) {
      const value =
        endpoints.revokeWith === 'refresh_token' ? tokens.refreshToken : tokens.accessToken;
      if (value === null) {
        throw new ProviderConfigError(`${label} grant holds no ${endpoints.revokeWith} to revoke`);
      }
      const response = await post(endpoints.revocationUrl, {
        token: value,
        token_type_hint: endpoints.revokeWith,
      });
      if (!response.ok) {
        throw classify(
          label,
          response.status,
          await response.json().catch(() => null),
          retryAfterOf(response)
        );
      }
    },
  };
}
