import type { Env } from '../env';

export interface ProviderGrant {
  accessToken: string;
  /** Null for a grant the provider issued without one; it then never renews. */
  refreshToken: string | null;
  /** A display label for the account the grant reaches, when the provider names one. */
  workspace: string | null;
  /** Space-separated scopes the provider reports granting, when it reports them. */
  scope?: string | null;
}

export interface ProviderTokens {
  accessToken: string;
  refreshToken: string | null;
}

/** The token endpoints of one provider; every failure throws a `provider-errors` class. */
export interface OAuthTokenClient {
  /** `codeVerifier` is set exactly when the provider takes PKCE at the token endpoint. */
  exchangeCode(code: string, codeVerifier: string | null): Promise<ProviderGrant>;
  refreshGrant(refreshToken: string): Promise<ProviderGrant>;
  /** Ends the whole grant; each provider picks which of the two tokens does that. */
  revokeGrant(tokens: ProviderTokens): Promise<void>;
}

/**
 * One OAuth integration: everything the shared connect, renew and revoke code needs to know about
 * it. `C` is the provider's full API client, which its own routes call with a fresh token.
 */
export interface OAuthProvider<C> {
  /** The store key and the `/v1/integrations/<id>` path segment. */
  readonly id: string;
  /** The provider's name as log lines and the deep-link page show it. */
  readonly label: string;
  createClient(env: Env): C;
  tokens(client: C): OAuthTokenClient;
  /** False, after logging which, while the provider's credentials are not provisioned. */
  credentialsConfigured(env: Env): boolean;
  /** The consent URL; `codeChallenge` is set exactly when `upstreamPkce` is. */
  authorizeUrl(
    env: Env,
    params: { redirectUri: string; state: string; codeChallenge: string | null }
  ): URL;
  /**
   * The authorization server's issuer, for providers that send `iss` on the callback (RFC 9207).
   * Checked so a code minted by one provider can never be redeemed as another's.
   */
  readonly issuer?: string;
  /** True when the provider requires S256 PKCE between our server and its token endpoint. */
  readonly upstreamPkce: boolean;
  /** A reason to refuse a grant the user narrowed at consent, or null to accept it. */
  refuseGrant?(grant: ProviderGrant): string | null;
  /** When the access token expires (ms), so it renews before a call fails; null when unknown. */
  accessTokenExpiry?(accessToken: string): number | null;
  /** Maps a provider-specific failure onto a response; null leaves it to the shared mapping. */
  extraProblem?(error: unknown, userId: string): Response | null;
}

export function callbackPath(providerId: string): string {
  return `/v1/integrations/${providerId}/callback`;
}

/** Erases the client type for lists of providers; sound because `tokens` only ever gets a client from the same provider's `createClient`. */
export function eraseClient<C>(provider: OAuthProvider<C>): OAuthProvider<unknown> {
  return provider as unknown as OAuthProvider<unknown>;
}
