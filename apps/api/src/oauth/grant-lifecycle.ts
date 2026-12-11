import { DAY_IN_MS, logger } from '@cuewise/shared';
import {
  decryptSecret,
  encryptSecret,
  isSecretKey,
  requireProviderTokenKey,
  type SealedSecret,
  sha256Hex,
} from '../crypto-utils';
import type { Env } from '../env';
import { type DetachableContext, detach } from '../http';
import { problem } from '../problem-details';
import type {
  FingerprintedToken,
  ProviderConnection,
  RenewalClaim,
  ReplacedGrant,
  SealedGrant,
  SyncStore,
} from '../store';
import type { OAuthProvider, ProviderGrant, ProviderTokens } from './provider';
import {
  ProviderAuthError,
  ProviderConfigError,
  ProviderUnavailableError,
} from './provider-errors';

export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown';
}

// `name`, not `message`, for decrypt failures: WebCrypto's message is runtime-authored and not
// guaranteed secret-free, and the log message says which step failed.
export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown';
}

// Best-effort and never throws, so no cleanup path can be trapped by the provider being down.
export async function revokeUpstream<C>(
  provider: OAuthProvider<C>,
  client: C,
  tokens: ProviderTokens,
  userId: string | null
): Promise<boolean> {
  try {
    await provider.tokens(client).revokeGrant(tokens);
    return true;
  } catch (error) {
    if (error instanceof ProviderAuthError || error instanceof ProviderUnavailableError) {
      logger.warn(`Could not revoke a ${provider.label} token upstream`, {
        userId,
        reason: reasonOf(error),
      });
      // A provider that reports a token fault on a revoke has already forgotten the token.
      return error instanceof ProviderAuthError;
    }
    // Our config, or our bug: fails for every user, so it must be loud.
    logger.error(`${provider.label} revocation failed on our side`, error, { userId });
    return false;
  }
}

/** `unreadable` is our key, not the provider: it hits every grant alike, and retrying cannot help. */
export type RevokeOutcome = 'revoked' | 'retry' | 'unreadable';

type SealedPair = SealedSecret & Pick<SealedGrant, 'refreshCiphertext' | 'refreshIv'>;

async function openTokens(sealed: SealedPair, key: string): Promise<ProviderTokens> {
  const accessToken = await decryptSecret(sealed, key);
  const refresh = refreshPair(sealed);
  const refreshToken =
    refresh === null
      ? null
      : await decryptSecret({ ciphertext: refresh.refreshCiphertext, iv: refresh.refreshIv }, key);
  return { accessToken, refreshToken };
}

/** `revokeUpstream` for a sealed grant; one that cannot be opened is logged and skipped. */
export async function revokeSealed<C>(
  provider: OAuthProvider<C>,
  client: C,
  sealed: SealedPair,
  env: Env,
  userId: string | null
): Promise<RevokeOutcome> {
  const key = env.PROVIDER_TOKEN_KEY;
  if (!isSecretKey(key)) {
    logger.error(
      `PROVIDER_TOKEN_KEY is malformed; skipping upstream ${provider.label} revocation`,
      { userId }
    );
    return 'unreadable';
  }
  let tokens: ProviderTokens;
  try {
    tokens = await openTokens(sealed, key);
  } catch (error) {
    // A rotated key is systemic, and the tokens this row held stay live at the provider.
    logger.error(`Could not decrypt a ${provider.label} grant to revoke it upstream`, {
      userId,
      reason: errorName(error),
    });
    return 'unreadable';
  }
  return (await revokeUpstream(provider, client, tokens, userId)) ? 'revoked' : 'retry';
}

/**
 * A (re)connect leaves the grant it replaced live upstream, so it has to be revoked, unless the
 * provider handed back the same token, where revoking it would take the new connection with it.
 */
export async function revokeDisplacedGrant<C>(
  provider: OAuthProvider<C>,
  client: C,
  replaced: ReplacedGrant,
  stored: Pick<ReplacedGrant, 'tokenFingerprint'>,
  env: Env,
  userId: string
): Promise<boolean> {
  if (replaced.tokenFingerprint === stored.tokenFingerprint) {
    return true;
  }
  return (await revokeSealed(provider, client, replaced, env, userId)) === 'revoked';
}

/** For account deletion: the grants `deleteUser` removed, so each provider forgets them too. */
export async function revokeRemovedGrants(
  providers: readonly OAuthProvider<unknown>[],
  env: Env,
  userId: string,
  removed: readonly ProviderConnection[]
): Promise<void> {
  for (const connection of removed) {
    const provider = providers.find((candidate) => candidate.id === connection.provider);
    if (provider !== undefined) {
      await revokeSealed(provider, provider.createClient(env), connection, env, userId);
    }
  }
}

export async function sealGrant(grant: ProviderGrant, key: string): Promise<SealedGrant> {
  const access = await encryptSecret(grant.accessToken, key);
  const refresh = grant.refreshToken === null ? null : await encryptSecret(grant.refreshToken, key);
  return {
    ciphertext: access.ciphertext,
    iv: access.iv,
    refreshCiphertext: refresh === null ? null : refresh.ciphertext,
    refreshIv: refresh === null ? null : refresh.iv,
    workspace: grant.workspace,
    tokenFingerprint: await sha256Hex(grant.accessToken),
  };
}

/** The request a grant is opened for: its bindings, and where best-effort upstream work runs. */
export type GrantContext = DetachableContext & { readonly env: Env };

export interface OpenGrant<C> {
  readonly provider: OAuthProvider<C>;
  readonly context: GrantContext;
  readonly store: SyncStore;
  readonly client: C;
  readonly userId: string;
  readonly key: string;
  readonly connection: ProviderConnection;
  readonly accessToken: string;
}

/** No grant stored: a refused one still asks for a reconnect, so every device hears of it. */
export async function missingGrantProblem(
  store: SyncStore,
  userId: string,
  providerId: string
): Promise<Response> {
  return problem(
    (await store.isProviderRefused(userId, providerId))
      ? 'provider_reauth_required'
      : 'provider_not_connected'
  );
}

// Nothing is deleted on a decrypt failure: a rotated or mis-deployed key makes every grant
// unreadable at once, and putting it back must find them all. A reconnect replaces the row anyway.
export async function openGrant<C>(
  provider: OAuthProvider<C>,
  store: SyncStore,
  context: GrantContext,
  userId: string
): Promise<OpenGrant<C> | Response> {
  const key = requireProviderTokenKey(context.env);
  if (key === null) {
    return problem('internal');
  }
  const connection = await store.getProviderConnection(userId, provider.id);
  if (connection === null) {
    return missingGrantProblem(store, userId, provider.id);
  }
  let accessToken: string;
  try {
    accessToken = await decryptSecret(connection, key);
  } catch (error) {
    logger.error(`Stored ${provider.label} grant does not decrypt under the current key`, {
      userId,
      reason: errorName(error),
    });
    return problem('provider_reauth_required');
  }
  const client = provider.createClient(context.env);
  return { provider, context, store, client, userId, key, connection, accessToken };
}

interface RenewedGrant extends FingerprintedToken {
  readonly tokens: ProviderTokens;
}

function revokeDropped<C>(open: OpenGrant<C>, used: ProviderConnection | RenewedGrant) {
  const { provider, client, userId } = open;
  return 'tokens' in used
    ? revokeUpstream(provider, client, used.tokens, userId)
    : revokeSealed(provider, client, used, open.context.env, userId);
}

// Maps a provider failure onto the error contract. An auth fault drops the grant only while the
// row still holds the token this request used: a renewal race's loser must not delete the winner's.
async function providerProblem<C>(
  error: unknown,
  open: OpenGrant<C>,
  used: ProviderConnection | RenewedGrant
): Promise<Response> {
  const { provider, store, userId } = open;
  const label = provider.label;
  if (error instanceof ProviderAuthError) {
    // Logged before the store call, so a D1 fault cannot erase the provider's reason.
    logger.warn(`${label} auth fault`, { userId, reason: error.message });
    const dropped = await store.refuseProviderConnection(userId, provider.id, used);
    if (dropped) {
      logger.warn(`Dropped the ${label} grant after an auth fault`, { userId });
      // A grant renewed moments ago may still be live upstream despite the fault.
      await detach(open.context, revokeDropped(open, used));
      return problem('provider_reauth_required');
    }
    const current = await store.getProviderConnection(userId, provider.id);
    if (current === null) {
      // Gone mid-request: a concurrent refusal still asks for a reconnect, a disconnect does not.
      logger.warn(`${label} auth fault on a grant already disconnected`, { userId });
      return missingGrantProblem(store, userId, provider.id);
    }
    logger.warn(`${label} grant was renewed by a concurrent request; not dropping it`, { userId });
    return problem('upstream_unavailable', { detail: 'Please retry.' });
  }
  const extra = provider.extraProblem?.(error, userId) ?? null;
  if (extra !== null) {
    return extra;
  }
  if (error instanceof ProviderUnavailableError) {
    logger.warn(`${label} upstream unavailable`, { userId, reason: error.message });
    return problem('upstream_unavailable', {
      detail: error.message,
      ...(error.retryAfter === null ? {} : { retryAfter: error.retryAfter }),
    });
  }
  if (error instanceof ProviderConfigError) {
    logger.error(`${label} rejected our client or request`, error, { userId });
    return problem('internal');
  }
  throw error;
}

// Named by role so the access pair (bare `ciphertext`/`iv`) cannot be handed in as the refresh one.
interface RefreshPair {
  readonly refreshCiphertext: string;
  readonly refreshIv: string;
}

// A renewal that has not stored a result within this long is taken to have crashed.
const RENEWAL_STALE_MS = 30_000;

// Never throws: on every failure path the claim is a courtesy, and it goes stale on its own.
async function releaseClaim<C>(open: OpenGrant<C>, claim: RenewalClaim): Promise<void> {
  try {
    await open.store.releaseProviderRenewal(open.userId, open.provider.id, claim);
  } catch (error) {
    logger.warn(
      `Could not release the ${open.provider.label} renewal claim; it goes stale in ${RENEWAL_STALE_MS / 1000}s`,
      { userId: open.userId, reason: reasonOf(error) }
    );
  }
}

/** Trades the stored refresh token for a new grant and persists it: tokens only, never the row. */
async function renewGrant<C>(
  open: OpenGrant<C>,
  refresh: RefreshPair
): Promise<RenewedGrant | Response> {
  const { provider, userId, client, store } = open;
  const label = provider.label;
  let refreshToken: string;
  try {
    refreshToken = await decryptSecret(
      { ciphertext: refresh.refreshCiphertext, iv: refresh.refreshIv },
      open.key
    );
  } catch (error) {
    // The access token opened under this key moments ago, so the row is inconsistent and will stay
    // so: only a reconnect fixes it, and 500s would never prompt one.
    logger.error(`Stored ${label} refresh token does not decrypt under the current key`, {
      userId,
      reason: errorName(error),
    });
    return problem('provider_reauth_required');
  }
  const claimedAt = await store.claimProviderRenewal(
    userId,
    provider.id,
    open.connection,
    RENEWAL_STALE_MS
  );
  if (claimedAt === null) {
    if ((await store.getProviderConnection(userId, provider.id)) === null) {
      logger.warn(`${label} grant was disconnected before renewal`, { userId });
      return missingGrantProblem(store, userId, provider.id);
    }
    // Another request holds the renewal, or already replaced the token this one opened; this
    // request's refresh token is about to be, or already is, the one the provider rotated away.
    logger.warn(`${label} renewal held or overtaken by another request`, { userId });
    return problem('upstream_unavailable', { detail: 'Please retry.' });
  }
  let grant: ProviderGrant;
  try {
    grant = await provider.tokens(client).refreshGrant(refreshToken);
  } catch (error) {
    // Named separately from the primary call's fault: an operator must be able to see that
    // renewal is what keeps failing.
    logger.warn(`${label} grant renewal failed`, { userId, reason: reasonOf(error) });
    await releaseClaim(open, claimedAt);
    return providerProblem(error, open, open.connection);
  }
  // From here the new token is minted but unstored: every failure revokes it, so it is not left
  // live with nobody holding it.
  const minted: ProviderTokens = {
    accessToken: grant.accessToken,
    refreshToken: grant.refreshToken ?? refreshToken,
  };
  let sealed: SealedGrant;
  try {
    sealed = await sealGrant(grant, open.key);
  } catch (error) {
    // Answered, not thrown: onError would log WebCrypto's message, which is not guaranteed secret-free.
    logger.error(`${label} renewal could not be sealed; revoking the new token`, {
      userId,
      reason: errorName(error),
    });
    await revokeUpstream(provider, client, minted, userId);
    await releaseClaim(open, claimedAt);
    return problem('internal');
  }
  const { ciphertext, iv, tokenFingerprint } = sealed;
  // RFC 6749 §6: a refresh reply without a refresh token leaves the one presented valid.
  const kept = grant.refreshToken === null ? refresh : sealed;
  let stored: boolean;
  try {
    stored = await store.updateProviderTokens(
      userId,
      provider.id,
      {
        ciphertext,
        iv,
        refreshCiphertext: kept.refreshCiphertext,
        refreshIv: kept.refreshIv,
        tokenFingerprint,
      },
      open.connection
    );
  } catch (error) {
    logger.error(`${label} renewal could not be stored; revoking the new token`, error, {
      userId,
    });
    await revokeUpstream(provider, client, minted, userId);
    await releaseClaim(open, claimedAt);
    throw error;
  }
  if (!stored) {
    // The row was disconnected or replaced by a reconnect while this renewal ran.
    await revokeUpstream(provider, client, minted, userId);
    if ((await store.getProviderConnection(userId, provider.id)) === null) {
      logger.warn(`${label} grant was disconnected during renewal; revoked the new token`, {
        userId,
      });
      return missingGrantProblem(store, userId, provider.id);
    }
    logger.warn(`${label} grant was replaced during renewal; revoked the new token`, { userId });
    return problem('upstream_unavailable', { detail: 'Please retry.' });
  }
  return { tokens: minted, tokenFingerprint };
}

function refreshPair(
  connection: Pick<SealedGrant, 'refreshCiphertext' | 'refreshIv'>
): RefreshPair | null {
  if (connection.refreshCiphertext === null || connection.refreshIv === null) {
    return null;
  }
  return { refreshCiphertext: connection.refreshCiphertext, refreshIv: connection.refreshIv };
}

// Renewed this long before expiry, so a call never starts with a token about to lapse in flight.
const EXPIRY_SKEW_MS = 60_000;

function expiresSoon<C>(open: OpenGrant<C>, now: number): boolean {
  const expiry = open.provider.accessTokenExpiry?.(open.accessToken) ?? null;
  return expiry !== null && expiry - EXPIRY_SKEW_MS <= now;
}

/** Renews before the call when the token is about to expire, else once on an auth fault. Provider
 * failures are answered here; anything else reaches onError as a 500. */
export async function withFreshToken<C, T>(
  open: OpenGrant<C>,
  attempt: (accessToken: string) => Promise<T>,
  now: number = Date.now()
): Promise<T | Response> {
  const refresh = refreshPair(open.connection);
  let renewed: RenewedGrant;
  if (refresh !== null && expiresSoon(open, now)) {
    const outcome = await renewGrant(open, refresh);
    if (outcome instanceof Response) {
      return outcome;
    }
    renewed = outcome;
  } else {
    try {
      return await attempt(open.accessToken);
    } catch (error) {
      if (!(error instanceof ProviderAuthError) || refresh === null) {
        return providerProblem(error, open, open.connection);
      }
      const outcome = await renewGrant(open, refresh);
      if (outcome instanceof Response) {
        return outcome;
      }
      renewed = outcome;
    }
  }
  try {
    return await attempt(renewed.tokens.accessToken);
  } catch (error) {
    return providerProblem(error, open, renewed);
  }
}

const PARKED_GRANT_BATCH = 25;
// Grants per sweep across every provider, one revoke each: under the 50 subrequests the Workers
// free plan allows one invocation. A backlog past it waits for the next day's run.
const SWEEP_REVOKE_BUDGET = 40;
// A grant still unrevokable this long after expiry is dropped rather than retried forever.
const PARKED_GRANT_RETRY_MS = 7 * DAY_IN_MS;

export interface ParkedGrantSweep {
  swept: number;
  revoked: number;
  failed: number;
  abandoned: number;
  // Stopped early on consecutive unreadable grants: the key is wrong, and each further row would
  // only be tried, and eventually abandoned, for nothing.
  halted: boolean;
}

const SYSTEMIC_FAULT_STREAK = 3;

/** For the daily cron: expired parked grants were never claimed, so each provider must forget them. */
export async function revokeExpiredParkedGrants(
  store: SyncStore,
  providers: readonly OAuthProvider<unknown>[],
  env: Env,
  now: number
): Promise<ParkedGrantSweep> {
  const sweep: ParkedGrantSweep = { swept: 0, revoked: 0, failed: 0, abandoned: 0, halted: false };
  if (requireProviderTokenKey(env) === null) {
    return sweep;
  }
  let budget = SWEEP_REVOKE_BUDGET;
  let unreadableStreak = 0;
  for (const provider of providers) {
    const client = provider.createClient(env);
    while (budget > 0) {
      const page = Math.min(PARKED_GRANT_BATCH, budget);
      // A row this run has tried is marked or deleted, so the next list cannot return it again.
      const batch = await store.listExpiredParkedGrants(provider.id, now, page);
      if (batch.length === 0) {
        break;
      }
      // Bounded by `page`, so the budget cannot be overspent inside one batch.
      for (const parked of batch) {
        budget -= 1;
        sweep.swept += 1;
        const outcome = await revokeSealed(provider, client, parked.grant, env, null);
        unreadableStreak = outcome === 'unreadable' ? unreadableStreak + 1 : 0;
        if (outcome === 'revoked') {
          await store.deleteParkedGrant(parked.codeHash);
          sweep.revoked += 1;
        } else if (outcome !== 'unreadable' && now - parked.expiresAt >= PARKED_GRANT_RETRY_MS) {
          // The row is about to go, so name it: the hash of a long-expired single-use code is the
          // only handle an operator has for the token left live upstream.
          logger.error(
            `Gave up revoking an unclaimed ${provider.label} grant; it may still be live at ${provider.label}`,
            {
              codeHash: parked.codeHash,
              expiresAt: parked.expiresAt,
              workspace: parked.grant.workspace,
            }
          );
          await store.deleteParkedGrant(parked.codeHash);
          sweep.abandoned += 1;
        } else {
          await store.markParkedGrantAttempted(parked.codeHash, now);
          sweep.failed += 1;
        }
        if (unreadableStreak >= SYSTEMIC_FAULT_STREAK) {
          logger.error('Stopped the parked-grant sweep: grants keep failing to decrypt', {
            unreadable: unreadableStreak,
          });
          sweep.halted = true;
          return sweep;
        }
      }
    }
  }
  return sweep;
}
