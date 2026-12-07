import { logger } from '@cuewise/shared';
import type { Hono } from 'hono';
import type { AuthVars } from '../auth-middleware';
import type { Env } from '../env';
import type { AppDepsResolved } from '../index';
import { registerOAuthConnectRoutes } from '../oauth/connect-routes';
import { openGrant, withFreshToken } from '../oauth/grant-lifecycle';
import { jwtExpiry } from '../oauth/jwt-expiry';
import { callbackPath, type OAuthProvider, type OAuthTokenClient } from '../oauth/provider';
import { createStandardTokenClient } from '../oauth/token-client';
import { problem } from '../problem-details';
import { listReceivedEmails, type ResendFetch } from '../resend-client';

const PROVIDER = 'resend';
const RESEND_ISSUER = 'https://api.resend.com';
// The only scope that reads received mail: `emails:send` reaches the sending routes alone.
const READ_SCOPE = 'full_access';

export interface ResendClient {
  readonly fetch: ResendFetch;
  readonly tokens: OAuthTokenClient;
}

export function resendProvider(fetchFn: ResendFetch): OAuthProvider<ResendClient> {
  return {
    id: PROVIDER,
    label: 'Resend',
    issuer: RESEND_ISSUER,
    createClient: (env) => ({
      fetch: fetchFn,
      tokens: createStandardTokenClient(
        {
          label: 'resend',
          tokenUrl: `${RESEND_ISSUER}/oauth/token`,
          revocationUrl: `${RESEND_ISSUER}/oauth/revoke`,
          clientId: env.RESEND_CLIENT_ID,
          clientSecret: env.RESEND_CLIENT_SECRET,
          redirectUri: `${env.PUBLIC_BASE_URL}${callbackPath(PROVIDER)}`,
          // Resend refuses access-token revocation; the refresh token ends the grant.
          revokeWith: 'refresh_token',
        },
        fetchFn
      ),
    }),
    tokens: (client) => client.tokens,
    credentialsConfigured(env) {
      if (!env.RESEND_CLIENT_ID || !env.RESEND_CLIENT_SECRET) {
        logger.error('Resend integration credentials are not configured');
        return false;
      }
      return true;
    },
    authorizeUrl(env, { redirectUri, state, codeChallenge }) {
      const url = new URL(`${RESEND_ISSUER}/oauth/authorize`);
      url.searchParams.set('client_id', env.RESEND_CLIENT_ID);
      url.searchParams.set('response_type', 'code');
      url.searchParams.set('redirect_uri', redirectUri);
      url.searchParams.set('scope', READ_SCOPE);
      url.searchParams.set('state', state);
      if (codeChallenge !== null) {
        url.searchParams.set('code_challenge', codeChallenge);
        url.searchParams.set('code_challenge_method', 'S256');
      }
      return url;
    },
    upstreamPkce: true,
    // The consent screen lets the user narrow to sending access, which cannot read mail.
    refuseGrant: (grant) =>
      grant.scope?.split(' ').includes(READ_SCOPE) ? null : `granted scope lacks ${READ_SCOPE}`,
    accessTokenExpiry: jwtExpiry,
  };
}

export function registerResendRoutes(
  app: Hono<{ Bindings: Env } & AuthVars>,
  deps: AppDepsResolved
): void {
  const provider = resendProvider(deps.resendFetch);
  registerOAuthConnectRoutes(app, deps, provider);

  app.get('/v1/integrations/resend/emails', async (c) => {
    const store = deps.storeFactory(c.env.DB);
    const userId = c.get('userId');
    const grant = await openGrant(provider, store, c.env, userId);
    if (grant instanceof Response) {
      return grant;
    }
    if (grant.connection.refreshCiphertext === null) {
      // A pasted API key from before OAuth: no refresh token, and no longer a way to connect.
      await store.deleteProviderConnectionIfUnchanged(userId, PROVIDER, grant.connection);
      return problem('provider_reauth_required');
    }
    const emails = await withFreshToken(grant, (token) =>
      listReceivedEmails(grant.client.fetch, token)
    );
    return emails instanceof Response ? emails : c.json({ emails });
  });
}
