import type { ConsentWindow } from '@cuewise/app';
import { logger } from '@cuewise/shared';
import { OAuthCancelledError, type OAuthDriver } from '../platform/oauth-driver';

/** Must exactly match an ALLOWED_RETURN_URIS entry on the server. */
export const RESEND_RETURN_URI = 'cuewise://resend';

/**
 * Consent in the system browser, returning on a `cuewise://` deep link. `returnUri` must match an
 * ALLOWED_RETURN_URIS entry on the server, and `driver` must be built with it as its prefix.
 */
export function createTauriConsentWindow(
  returnUri: string,
  driver: OAuthDriver,
  label: string
): ConsentWindow & { cancel(): void } {
  // Latched, since a cancel during start()'s fetch has no pending driver flow to reject yet.
  let cancelled = false;
  return {
    // A browser that never opened or a callback that never came throws, so the caller reports it.
    async authorize(start) {
      cancelled = false;
      const url = await start(returnUri);
      if (cancelled) {
        logger.info(`${label} connect cancelled from the app`);
        return null;
      }
      try {
        return await driver.authorize(url);
      } catch (error) {
        if (error instanceof OAuthCancelledError) {
          logger.info(`${label} connect cancelled from the app`);
          return null;
        }
        throw error;
      }
    },
    cancel() {
      cancelled = true;
      driver.cancel();
    },
  };
}
