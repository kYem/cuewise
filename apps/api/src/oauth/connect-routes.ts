import { logger } from '@cuewise/shared';
import type { Hono } from 'hono';
import type { AuthVars } from '../auth-middleware';
import {
  hmacBase64Url,
  randomToken,
  requireProviderTokenKey,
  sha256Base64Url,
  signState,
  verifyState,
} from '../crypto-utils';
import type { Env } from '../env';
import { detach, ERROR_CODE_RE, parseJsonBody } from '../http';
import type { AppDepsResolved } from '../index';
import { problem, requireNonEmptyString, type ValidationIssue } from '../problem-details';
import {
  type BounceState,
  CODE_CHALLENGE_RE,
  CODE_VERIFIER_RE,
  codeVerifierIssue,
  isAllowedReturnUri,
  MAX_ONE_TIME_CODE_LENGTH,
  requireStateSigningKey,
  respondWithDeepLink,
  respondWithDeepLinkError,
  toBounceState,
} from '../routes/bounce-shared';
import type { ReplacedGrant, SealedGrant } from '../store';
import {
  errorName,
  revokeDisplacedGrant,
  revokeSealed,
  revokeUpstream,
  sealGrant,
} from './grant-lifecycle';
import { callbackPath, type OAuthProvider, type ProviderGrant } from './provider';
import {
  ProviderAuthError,
  ProviderConfigError,
  ProviderUnavailableError,
} from './provider-errors';

/** Sanitized vocabulary for the deep link; nothing attacker-shaped rides back to the app. */
type ConnectOutcome = 'access_denied' | 'connect_failed' | 'server_error' | 'insufficient_scope';

// The authorize-endpoint errors a misbuilt URL or integration config produces (RFC 6749 §4.1.2.1).
const OUR_AUTHORIZE_FAULTS = new Set([
  'invalid_request',
  'unauthorized_client',
  'invalid_scope',
  'unsupported_response_type',
]);

// The extension's launchWebAuthFlow ends on a navigation to its https redirect URL, which a plain
// 302 is; the interstitial exists for custom schemes, whose redirect would strand the tab.
function redirectTo(target: URL): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

function returnWithCode(label: string, returnUri: string, code: string): Response {
  const target = new URL(returnUri);
  target.searchParams.set('code', code);
  if (target.protocol === 'https:') {
    return redirectTo(target);
  }
  return respondWithDeepLink(target, `${label} is connected.`);
}

function returnWithError(label: string, returnUri: string, outcome: ConnectOutcome): Response {
  const target = new URL(returnUri);
  if (target.protocol === 'https:') {
    target.searchParams.set('error', outcome);
    return redirectTo(target);
  }
  return respondWithDeepLinkError(
    returnUri,
    outcome,
    `Connecting ${label} didn't complete — return to Cuewise.`
  );
}

/**
 * The verifier for providers that take PKCE at their token endpoint. Derived from the state's
 * nonce under our signing key, so it is never stored and never rides in a URL the way the state does.
 */
function upstreamVerifier(providerId: string, nonce: string, signingKey: string): Promise<string> {
  return hmacBase64Url(`${providerId}:pkce:${nonce}`, signingKey);
}

/** Registers start, callback, claim and disconnect under `/v1/integrations/<id>`. */
export function registerOAuthConnectRoutes<C>(
  app: Hono<{ Bindings: Env } & AuthVars>,
  deps: AppDepsResolved,
  provider: OAuthProvider<C>
): void {
  const base = `/v1/integrations/${provider.id}`;
  const label = provider.label;

  function configured(env: Env): boolean {
    return provider.credentialsConfigured(env) && requireProviderTokenKey(env) !== null;
  }

  // Answers JSON rather than a 302 so the app opens the URL itself. The state carries no
  // identity: whose account the grant lands in is decided at /claim, by a session.
  app.get(`${base}/start`, async (c) => {
    const returnUri = c.req.query('return_uri') ?? '';
    const codeChallenge = c.req.query('code_challenge') ?? '';
    const issues: ValidationIssue[] = [];
    if (!isAllowedReturnUri(returnUri, c.env)) {
      issues.push({ pointer: '/return_uri', detail: 'return_uri is not allowlisted.' });
    }
    if (!CODE_CHALLENGE_RE.test(codeChallenge)) {
      issues.push({
        pointer: '/code_challenge',
        detail: 'code_challenge must be exactly 43 base64url characters.',
      });
    }
    if (issues.length > 0) {
      return problem('invalid_request', { errors: issues });
    }
    const signingKey = requireStateSigningKey(c.env);
    if (signingKey === null || !configured(c.env)) {
      return problem('internal');
    }
    const nonce = randomToken();
    const state = await signState({ returnUri, codeChallenge, nonce }, signingKey);
    const upstreamChallenge = provider.upstreamPkce
      ? await sha256Base64Url(await upstreamVerifier(provider.id, nonce, signingKey))
      : null;
    const url = provider.authorizeUrl(c.env, {
      redirectUri: `${c.env.PUBLIC_BASE_URL}${callbackPath(provider.id)}`,
      state,
      codeChallenge: upstreamChallenge,
    });
    return c.json({ authorizeUrl: url.toString() });
  });

  async function exchange(
    env: Env,
    state: BounceState,
    signingKey: string,
    code: string
  ): Promise<ProviderGrant | Response> {
    const verifier = provider.upstreamPkce
      ? await upstreamVerifier(provider.id, state.nonce, signingKey)
      : null;
    try {
      return await provider.tokens(provider.createClient(env)).exchangeCode(code, verifier);
    } catch (error) {
      if (error instanceof ProviderConfigError) {
        logger.error(`${label} rejected our client or request`, error);
        return returnWithError(label, state.returnUri, 'server_error');
      }
      if (error instanceof ProviderAuthError || error instanceof ProviderUnavailableError) {
        // A code the provider would not exchange, or the provider being down: neither is ours.
        logger.warn(`${label} connect did not complete`, { reason: error.message });
        return returnWithError(label, state.returnUri, 'connect_failed');
      }
      logger.error(`${label} connect failed`, error);
      return returnWithError(label, state.returnUri, 'server_error');
    }
  }

  // Unauthenticated: the provider redirects a browser here. It parks the grant behind a one-time
  // PKCE-bound code on the deep link; /claim binds it to a session.
  app.get(callbackPath(provider.id), async (c) => {
    const signingKey = requireStateSigningKey(c.env);
    if (signingKey === null) {
      return problem('internal');
    }
    const rawState = c.req.query('state') ?? '';
    if (rawState === '') {
      return problem('invalid_request', { detail: 'state is required.' });
    }
    const verified = await verifyState(rawState, signingKey);
    if (!verified.ok) {
      if (verified.reason === 'key_unavailable') {
        return problem('internal');
      }
      return problem('invalid_request', { detail: 'Bad state.' });
    }
    const state = toBounceState(verified.payload);
    // Re-checked, not trusted from the state: the allowlist may have tightened since it was minted.
    if (state === null || !isAllowedReturnUri(state.returnUri, c.env)) {
      return problem('invalid_request', { detail: 'Bad state.' });
    }
    if (provider.issuer !== undefined && c.req.query('iss') !== provider.issuer) {
      // RFC 9207 §2.4: a missing or foreign issuer means the response is not this provider's.
      logger.warn(`${label} callback carried a missing or foreign issuer`);
      return returnWithError(label, state.returnUri, 'server_error');
    }
    const denied = c.req.query('error');
    if (denied !== undefined) {
      if (denied === 'access_denied') {
        return returnWithError(label, state.returnUri, 'access_denied');
      }
      // Anyone holding a session can mint a state and hit this with any string, so only the
      // RFC 6749 codes that our authorize URL alone could cause are loud.
      if (denied === 'temporarily_unavailable' || denied === 'server_error') {
        // Theirs and retryable, like an outage at the exchange step.
        logger.warn(`${label} authorize step unavailable`, { error: denied });
        return returnWithError(label, state.returnUri, 'connect_failed');
      }
      if (OUR_AUTHORIZE_FAULTS.has(denied)) {
        logger.error(`${label} authorize step failed`, { error: denied });
      } else {
        logger.warn(`${label} authorize step failed`, {
          error: ERROR_CODE_RE.test(denied) ? denied : 'unrecognised',
        });
      }
      return returnWithError(label, state.returnUri, 'server_error');
    }
    const code = c.req.query('code') ?? '';
    if (code === '') {
      logger.warn(`${label} callback carried neither a code nor an error`);
      return returnWithError(label, state.returnUri, 'server_error');
    }
    if (!configured(c.env)) {
      return returnWithError(label, state.returnUri, 'server_error');
    }
    const grant = await exchange(c.env, state, signingKey, code);
    if (grant instanceof Response) {
      return grant;
    }
    // From here the grant is live but held by nobody: every failure revokes it.
    const client = provider.createClient(c.env);
    const minted = { accessToken: grant.accessToken, refreshToken: grant.refreshToken };
    const refusal = provider.refuseGrant?.(grant) ?? null;
    if (refusal !== null) {
      logger.warn(`Refused a ${label} grant`, { reason: refusal });
      await revokeUpstream(provider, client, minted, null);
      return returnWithError(label, state.returnUri, 'insufficient_scope');
    }
    let sealed: SealedGrant;
    try {
      sealed = await sealGrant(grant, c.env.PROVIDER_TOKEN_KEY);
    } catch (error) {
      logger.error(`${label} grant could not be sealed; revoking it`, {
        reason: errorName(error),
      });
      await revokeUpstream(provider, client, minted, null);
      return returnWithError(label, state.returnUri, 'server_error');
    }
    try {
      const oneTime = await deps
        .storeFactory(c.env.DB)
        .parkProviderGrant(provider.id, sealed, state.codeChallenge);
      return returnWithCode(label, state.returnUri, oneTime);
    } catch (error) {
      logger.error(`${label} grant could not be parked; revoking it`, error);
      await revokeUpstream(provider, client, minted, null);
      return returnWithError(label, state.returnUri, 'server_error');
    }
  });

  // The step that binds a grant to an account. Only a session can call it, and only with the
  // verifier whose challenge the state carried, so a grant lands where it was authorised.
  app.post(`${base}/claim`, async (c) => {
    const store = deps.storeFactory(c.env.DB);
    const userId = c.get('userId');
    const client = provider.createClient(c.env);
    const body = await parseJsonBody(c);
    if (body instanceof Response) {
      return body;
    }
    const record = body as { code?: unknown; codeVerifier?: unknown } | null;
    const code = record === null ? undefined : record.code;
    const codeVerifier = record === null ? undefined : record.codeVerifier;
    const issues: ValidationIssue[] = [];
    requireNonEmptyString(code, '/code', issues, { maxLength: MAX_ONE_TIME_CODE_LENGTH });
    if (typeof codeVerifier !== 'string' || !CODE_VERIFIER_RE.test(codeVerifier)) {
      issues.push(codeVerifierIssue(codeVerifier));
    }
    if (issues.length > 0 || typeof code !== 'string' || typeof codeVerifier !== 'string') {
      return problem('invalid_request', { errors: issues });
    }
    const consumed = await store.consumeParkedGrant(provider.id, code);
    if (consumed === null) {
      logger.warn(`${label} claim with an unknown, expired, or already-used code`, { userId });
      return problem('provider_claim_invalid');
    }
    const { grant, codeChallenge } = consumed;
    // Burned before verifying, like the sign-in bounces: a wrong verifier kills the code, and the
    // grant it parked can never be claimed now, so it must not stay live upstream.
    if ((await sha256Base64Url(codeVerifier)) !== codeChallenge) {
      logger.warn(`${label} claim failed the PKCE verifier check`, { userId });
      await revokeSealed(provider, client, grant, c.env, userId);
      return problem('provider_claim_invalid');
    }
    let replaced: ReplacedGrant | null;
    try {
      replaced = await store.putProviderGrant(userId, provider.id, grant);
    } catch (error) {
      // The code is already burned, so this grant can never be claimed again. Revoke it rather
      // than leave a live token nobody holds, and say so: a retry only sees provider_claim_invalid.
      logger.error(`${label} grant lost after its claim code was consumed`, error, { userId });
      await revokeSealed(provider, client, grant, c.env, userId);
      return problem('internal', { detail: 'The connection was not saved; please connect again.' });
    }
    // After the store, never before: a revoke that fails must not cost the user the connection
    // they just made, and the response does not wait for it either.
    if (replaced !== null) {
      await detach(c, revokeDisplacedGrant(provider, client, replaced, grant, c.env, userId));
    }
    return c.json({ workspace: grant.workspace });
  });

  // Never blocked on the token: removing a stored credential must work even when the key that
  // sealed it has rotated. Upstream revocation is best-effort for the same reason.
  app.delete(base, async (c) => {
    const userId = c.get('userId');
    const removed = await deps.storeFactory(c.env.DB).takeProviderConnection(userId, provider.id);
    if (removed === null) {
      return problem('provider_not_connected');
    }
    await detach(c, revokeSealed(provider, provider.createClient(c.env), removed, c.env, userId));
    return c.body(null, 204);
  });
}
