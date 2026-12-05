import {
  GMAIL_METADATA_SCOPE,
  type GmailAuth,
  GmailAuthRequiredError,
  GmailConsentDeclinedError,
} from '@cuewise/app';

export const GMAIL_PERMISSIONS: chrome.permissions.Permissions = {
  permissions: ['identity'],
  origins: ['https://gmail.googleapis.com/*', 'https://oauth2.googleapis.com/*'],
};

// Chrome's wording for a non-interactive call with no grant left, and for a "no" on consent.
const NO_GRANT = /not granted|revoked|interaction required|not signed in/i;
const DECLINED = /did not approve|access_denied|user (?:canceled|cancelled|denied)/i;

/** Whether the manifest carries the Chrome-extension OAuth client that getAuthToken needs. */
export function hasGoogleOAuthClient(): boolean {
  const oauth2 = chrome.runtime.getManifest().oauth2 as { client_id?: string } | undefined;
  return Boolean(oauth2?.client_id);
}

/** Tokens from the Chrome profile's Google account, for the Gmail scope alone. */
export function createChromeGmailAuth(): GmailAuth {
  return {
    requestAccess: () => chrome.permissions.request(GMAIL_PERMISSIONS),
    token: (interactive) =>
      new Promise((resolve, reject) => {
        if (!chrome.identity?.getAuthToken) {
          reject(new GmailAuthRequiredError('The identity permission is not granted'));
          return;
        }
        chrome.identity.getAuthToken(
          { interactive, scopes: [GMAIL_METADATA_SCOPE] },
          (result: string | chrome.identity.GetAuthTokenResult | undefined) => {
            const token = typeof result === 'string' ? result : result?.token;
            if (token && !chrome.runtime.lastError) {
              resolve(token);
              return;
            }
            const message = chrome.runtime.lastError?.message ?? 'No auth token';
            if (interactive && DECLINED.test(message)) {
              reject(new GmailConsentDeclinedError(message));
            } else if (NO_GRANT.test(message)) {
              reject(new GmailAuthRequiredError(message));
            } else {
              reject(new Error(message));
            }
          }
        );
      }),
    forget: (token) =>
      new Promise((resolve) => {
        if (!chrome.identity?.removeCachedAuthToken) {
          resolve();
          return;
        }
        chrome.identity.removeCachedAuthToken({ token }, () => resolve());
      }),
  };
}
