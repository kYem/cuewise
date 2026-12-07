import { logger } from '@cuewise/shared';
import { computeCodeChallenge, generateCodeVerifier } from '../utils/pkce';

/** The platform's consent window: a web auth flow in the extension, the system browser on macOS. */
export interface ConsentWindow {
  /**
   * The URL consent returned to, or null if abandoned; may reject if it failed.
   * `start` runs after any click-bound prompt.
   */
  authorize(start: (returnUri: string) => Promise<string>): Promise<string | null>;
  /** Makes a pending authorize() answer null; omitted where consent reports its own close. */
  cancel?(): void;
}

/** The generic connect routes of the sync API client, declared structurally so this package stays off it. */
export interface IntegrationConnectApi {
  /** Answers the provider's consent URL; the state it carries names no account. */
  startIntegration(provider: string, returnUri: string, codeChallenge: string): Promise<string>;
  claimIntegration(provider: string, code: string, codeVerifier: string): Promise<void>;
  disconnectIntegration(provider: string): Promise<void>;
}

/**
 * `denied`: the user declined at consent. `narrowed`: they granted less than the integration needs.
 * `failed`: the round trip came back without a code, already logged.
 */
export type ConnectOutcome = 'connected' | 'cancelled' | 'denied' | 'narrowed' | 'failed';

/**
 * One OAuth connect: consent in the platform's window, then a claim that binds the parked grant
 * to this session with the verifier only this device holds. A failed claim rejects.
 */
export async function connectIntegration(options: {
  label: string;
  consent: ConsentWindow;
  start: (returnUri: string, codeChallenge: string) => Promise<string>;
  claim: (code: string, codeVerifier: string) => Promise<void>;
}): Promise<ConnectOutcome> {
  const verifier = generateCodeVerifier();
  const redirect = await options.consent.authorize(async (returnUri) =>
    options.start(returnUri, await computeCodeChallenge(verifier))
  );
  if (redirect === null) {
    return 'cancelled';
  }
  const params = new URL(redirect).searchParams;
  const error = params.get('error');
  if (error === 'access_denied') {
    return 'denied';
  }
  if (error === 'insufficient_scope') {
    return 'narrowed';
  }
  const code = params.get('code');
  if (error !== null || code === null) {
    // The Worker only ever returns its own sanitized vocabulary here, so it is safe to log.
    logger.warn(`${options.label} connect returned no code`, { error });
    return 'failed';
  }
  await options.claim(code, verifier);
  return 'connected';
}
