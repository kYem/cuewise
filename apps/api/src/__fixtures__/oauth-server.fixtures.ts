import { env } from 'cloudflare:test';
import { sha256Base64Url } from '../crypto-utils';
import { D1SyncStore } from '../d1-store';
import { createApp } from '../index';
import { createNotionClient } from '../notion-client';
import { signedInToken } from './api-test-helpers.fixtures';
import { requireHeader, TEST_CODE_VERIFIER } from './bounce.fixtures';
import { TEST_PROVIDER_KEY, TEST_STATE_SIGNING_KEY } from './notion.fixtures';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface Issued {
  scope: string;
  refreshToken: string | null;
}

export interface ServerOptions {
  /** Seconds until a minted access token expires; negative mints one already expired. */
  accessTtlSeconds?: number;
  /** The scope consent granted; Resend lets the user narrow to `emails:send`. */
  grantedScope?: string;
  /** A status every read answers with a live token, as an upstream outage would. */
  readStatus?: number;
  received?: unknown[];
  /** Refreshes answer without a refresh_token, leaving the presented one live (RFC 6749 §6). */
  refreshOmitsRefreshToken?: boolean;
  /** What every refresh answers instead of a grant, as a failing token endpoint would. */
  refreshAnswer?: { status: number; body: unknown; headers?: Record<string, string> };
}

/** An authorization server and resource API in a provider's real wire format, rotating refresh
 * tokens and refusing revoked or rotated-away grants as the real one does. */
export class FakeAuthorizationServer {
  private serial = 0;
  private readonly codes = new Map<string, { challenge: string | null }>();
  private readonly access = new Map<string, { expiresAt: number; refreshToken: string | null }>();
  private readonly refresh = new Map<string, Issued>();
  readonly revoked: string[] = [];
  readonly refreshCalls: string[] = [];
  readonly dataCalls: string[] = [];
  readonly writes: { method: string; path: string; body: unknown }[] = [];
  readonly issuedAccessTokens: string[] = [];
  options: ServerOptions;

  constructor(
    readonly dialect: 'resend' | 'notion',
    options: ServerOptions = {}
  ) {
    this.options = options;
  }

  /** A code the authorize step would have issued; `challenge` is what /start sent upstream. */
  issueCode(challenge: string | null = null): string {
    const code = `code-${++this.serial}`;
    this.codes.set(code, { challenge });
    return code;
  }

  liveRefreshTokens(): string[] {
    return [...this.refresh.keys()];
  }

  expireAccessTokens(): void {
    for (const [token, entry] of this.access) {
      this.access.set(token, { ...entry, expiresAt: 0 });
    }
  }

  /** Ends every grant at the provider, as the user removing the app there would. */
  revokeEveryGrant(): void {
    this.refresh.clear();
    this.expireAccessTokens();
  }

  private mintAccess(refreshToken: string | null): string {
    const ttl = this.options.accessTtlSeconds ?? 900;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const id = ++this.serial;
    const token =
      this.dialect === 'resend'
        ? `${btoa('{"alg":"none"}')}.${btoa(JSON.stringify({ exp, jti: id })).replace(/=+$/, '')}.sig`
        : `notion-access-${id}`;
    this.access.set(token, { expiresAt: exp * 1000, refreshToken });
    this.issuedAccessTokens.push(token);
    return token;
  }

  private mintGrant(scope: string, kept: string | null = null): Record<string, unknown> {
    const refreshToken = kept ?? `refresh-${++this.serial}`;
    this.refresh.set(refreshToken, { scope, refreshToken });
    const accessToken = this.mintAccess(refreshToken);
    const issued = kept === null ? { refresh_token: refreshToken } : {};
    return this.dialect === 'resend'
      ? { access_token: accessToken, token_type: 'Bearer', expires_in: 900, ...issued, scope }
      : { access_token: accessToken, ...issued, workspace_name: 'Acme' };
  }

  private json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  }

  private async params(init: RequestInit | undefined): Promise<Record<string, string>> {
    const raw = typeof init?.body === 'string' ? init.body : '';
    return this.dialect === 'resend'
      ? Object.fromEntries(new URLSearchParams(raw))
      : (JSON.parse(raw || '{}') as Record<string, string>);
  }

  private async token(params: Record<string, string>): Promise<Response> {
    if (params.grant_type === 'authorization_code') {
      const issued = this.codes.get(params.code ?? '');
      this.codes.delete(params.code ?? '');
      if (issued === undefined) {
        return this.json({ error: 'invalid_grant' }, 400);
      }
      if (issued.challenge !== null) {
        const digest = await crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(params.code_verifier ?? '')
        );
        const computed = btoa(String.fromCharCode(...new Uint8Array(digest)))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
        if (computed !== issued.challenge) {
          return this.json({ error: 'invalid_grant', error_description: 'PKCE mismatch' }, 400);
        }
      }
      return this.json(this.mintGrant(this.options.grantedScope ?? 'full_access'));
    }
    if (params.grant_type === 'refresh_token') {
      const presented = params.refresh_token ?? '';
      this.refreshCalls.push(presented);
      const answer = this.options.refreshAnswer;
      if (answer !== undefined) {
        return this.json(answer.body, answer.status, answer.headers);
      }
      const issued = this.refresh.get(presented);
      if (issued === undefined) {
        return this.json({ error: 'invalid_grant' }, 400);
      }
      if (this.options.refreshOmitsRefreshToken) {
        return this.json(this.mintGrant(issued.scope, presented));
      }
      this.refresh.delete(presented);
      return this.json(this.mintGrant(issued.scope));
    }
    return this.json({ error: 'unsupported_grant_type' }, 400);
  }

  private revoke(params: Record<string, string>): Response {
    const presented = params.token ?? '';
    this.revoked.push(presented);
    const refreshToken = this.refresh.has(presented)
      ? presented
      : (this.access.get(presented)?.refreshToken ?? null);
    if (refreshToken !== null) {
      this.refresh.delete(refreshToken);
    }
    return new Response(this.dialect === 'resend' ? '' : '{}', { status: 200 });
  }

  private read(url: URL, init: RequestInit | undefined): Response {
    const bearer = new Headers(init?.headers).get('Authorization')?.replace(/^Bearer /, '') ?? '';
    this.dataCalls.push(bearer);
    const live = this.access.get(bearer);
    if (live === undefined || live.expiresAt <= Date.now()) {
      return this.json(
        {
          statusCode: 401,
          name: 'validation_error',
          message: '"exp" claim timestamp check failed',
        },
        401
      );
    }
    if (this.options.readStatus !== undefined) {
      return this.json({ message: 'down' }, this.options.readStatus);
    }
    if (this.dialect === 'notion') {
      return this.json({ results: [], has_more: false });
    }
    const method = init?.method ?? 'GET';
    if (method !== 'GET') {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
      this.writes.push({ method, path: url.pathname, body });
      return this.json({ object: 'thread', id: url.pathname.split('/').at(-1) });
    }
    return this.json({
      data: url.pathname === '/emails/receiving' ? (this.options.received ?? []) : [],
    });
  }

  readonly fetch: Fetch = async (input, init) => {
    const url = new URL(input);
    const path = url.pathname.replace(/^\/v1/, '');
    if (path === '/oauth/token') {
      return this.token(await this.params(init));
    }
    if (path === '/oauth/revoke') {
      return this.revoke(await this.params(init));
    }
    return this.read(url, init);
  };
}

export const TEST_RETURN_URI = 'https://ext.chromiumapp.org/oauth';

export function oauthEnv(overrides: Partial<typeof env> = {}): typeof env {
  return {
    ...env,
    PROVIDER_TOKEN_KEY: TEST_PROVIDER_KEY,
    STATE_SIGNING_KEY: TEST_STATE_SIGNING_KEY,
    PUBLIC_BASE_URL: 'https://api.example.test',
    ALLOWED_RETURN_URIS: TEST_RETURN_URI,
    NOTION_CLIENT_ID: 'notion-cid',
    NOTION_CLIENT_SECRET: 'notion-secret',
    RESEND_CLIENT_ID: 'resend-cid',
    RESEND_CLIENT_SECRET: 'resend-secret',
    ...overrides,
  };
}

export function appFor(server: FakeAuthorizationServer) {
  return createApp({
    resendFetch: server.fetch,
    notionClientFactory: (e) => createNotionClient(e, server.fetch as typeof fetch),
  });
}

export interface ProviderCase {
  id: 'resend' | 'notion';
  /** An authenticated route that makes one upstream read with the stored token. */
  readPath: string;
  issuer: string | null;
  /** Which token the provider's revocation endpoint must receive to end the grant. */
  revokesWith: 'refresh' | 'access';
  /** Whether the authorize URL carries a PKCE challenge of our own. */
  upstreamPkce: boolean;
}

export const RESEND_CASE: ProviderCase = {
  id: 'resend',
  readPath: '/v1/integrations/resend/emails',
  issuer: 'https://api.resend.com',
  revokesWith: 'refresh',
  upstreamPkce: true,
};

export const NOTION_CASE: ProviderCase = {
  id: 'notion',
  readPath: '/v1/integrations/notion/tables',
  issuer: null,
  revokesWith: 'access',
  upstreamPkce: false,
};

export const CASES: ProviderCase[] = [RESEND_CASE, NOTION_CASE];

export type App = ReturnType<typeof appFor>;

export function bearer(token: string): RequestInit {
  return { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };
}

export async function start(app: App, p: ProviderCase, token: string): Promise<URL> {
  const challenge = await sha256Base64Url(TEST_CODE_VERIFIER);
  const query = new URLSearchParams({ return_uri: TEST_RETURN_URI, code_challenge: challenge });
  const res = await app.request(
    `/v1/integrations/${p.id}/start?${query}`,
    bearer(token),
    oauthEnv()
  );
  if (res.status !== 200) {
    throw new Error(`start answered ${res.status}`);
  }
  return new URL((await res.json<{ authorizeUrl: string }>()).authorizeUrl);
}

/** Runs consent through the callback and answers where it sent the browser. */
export async function consent(
  app: App,
  server: FakeAuthorizationServer,
  p: ProviderCase,
  token: string,
  extra: Record<string, string> = {}
): Promise<URL> {
  const authorize = await start(app, p, token);
  const code = server.issueCode(authorize.searchParams.get('code_challenge'));
  const query = new URLSearchParams({
    code,
    state: authorize.searchParams.get('state') ?? '',
    ...(p.issuer === null ? {} : { iss: p.issuer }),
    ...extra,
  });
  const res = await app.request(`/v1/integrations/${p.id}/callback?${query}`, {}, oauthEnv());
  return new URL(requireHeader(res, 'Location'));
}

export async function claim(
  app: App,
  p: ProviderCase,
  token: string,
  code: string,
  verifier = TEST_CODE_VERIFIER
) {
  return app.request(
    `/v1/integrations/${p.id}/claim`,
    { ...bearer(token), method: 'POST', body: JSON.stringify({ code, codeVerifier: verifier }) },
    oauthEnv()
  );
}

export async function connected(p: ProviderCase, server = new FakeAuthorizationServer(p.id)) {
  const app = appFor(server);
  const { token, userId } = await signedInToken();
  const returned = await consent(app, server, p, token);
  const res = await claim(app, p, token, returned.searchParams.get('code') ?? '');
  if (res.status !== 200) {
    throw new Error(`claim answered ${res.status}`);
  }
  return { app, server, token, userId };
}

export function read(app: App, p: ProviderCase, token: string) {
  return app.request(p.readPath, bearer(token), oauthEnv());
}

export async function storedGrant(userId: string, p: ProviderCase) {
  return new D1SyncStore(env.DB).getProviderConnection(userId, p.id);
}
