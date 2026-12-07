import type { ConsentWindow } from '@cuewise/app';
import { describeThrown, logger } from '@cuewise/shared';

/**
 * Consent through `chrome.identity.launchWebAuthFlow`, returning to the extension's
 * `chromiumapp.org/<providerId>` URL, which the API's ALLOWED_RETURN_URIS must list.
 */
export function createChromeConsentWindow(providerId: string, label: string): ConsentWindow {
  return {
    async authorize(start) {
      // Asked before any network wait, which would outlast the click's user activation.
      let granted: boolean;
      try {
        granted = await chrome.permissions.request({ permissions: ['identity'] });
      } catch (error) {
        logger.error(`Failed to request the identity permission for ${label}`, error);
        return null;
      }
      if (!granted) {
        logger.warn(`${label} connect aborted: the identity permission was denied`);
        return null;
      }
      const url = await start(chrome.identity.getRedirectURL(providerId));
      try {
        const redirect = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
        return redirect ?? null;
      } catch (error) {
        // Chromium reports any window close this way, a provider-side error page included.
        logger.warn(`${label} consent window was closed or failed: ${describeThrown(error)}`, {
          error,
        });
        return null;
      }
    },
  };
}
