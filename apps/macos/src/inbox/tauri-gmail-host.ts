import { createGmailInboxHost, type GmailInboxHost, isGmailInboxEnabled } from '@cuewise/app';
import { logger } from '@cuewise/shared';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { tauriKeychain } from '../platform/keychain';
import { createTauriLoopbackOAuth } from '../platform/loopback-oauth';
import { createTauriGmailAuth } from './tauri-gmail-auth';

/** plugin-http rejects with a string or a plain Error; the shared host reads a TypeError as offline. */
export const gmailFetch: typeof fetch = (input, init) =>
  tauriFetch(input, init).catch((cause: unknown) => {
    throw new TypeError('Network request failed', { cause });
  });

/** Gmail on this Mac, when the build has the Gmail flag and a Google desktop OAuth client. */
export function createTauriGmailHost(): GmailInboxHost | undefined {
  const clientId = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_ID?.trim();
  const clientSecret = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_SECRET?.trim();
  if (!isGmailInboxEnabled()) {
    return undefined;
  }
  if (!clientId || !clientSecret) {
    logger.error('Gmail is enabled but the build has no Google desktop OAuth client');
    return undefined;
  }
  return createGmailInboxHost({
    auth: createTauriGmailAuth({
      clientId,
      clientSecret,
      loopback: createTauriLoopbackOAuth(),
      keychain: tauriKeychain,
      fetchFn: gmailFetch,
    }),
    fetchFn: gmailFetch,
    // The Mac app has no Google Calendar grant to share.
    grantShared: async () => false,
  });
}
