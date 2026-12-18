import { createGmailInboxHost, type GmailInboxHost, isGmailInboxEnabled } from '@cuewise/app';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { tauriKeychain } from '../platform/keychain';
import { createTauriLoopbackOAuth } from '../platform/loopback-oauth';
import { createTauriGmailAuth } from './tauri-gmail-auth';

/** Gmail on this Mac, when the build has the Gmail flag and a Google desktop OAuth client. */
export function createTauriGmailHost(): GmailInboxHost | undefined {
  const clientId = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_ID?.trim();
  const clientSecret = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_SECRET?.trim();
  if (!isGmailInboxEnabled() || !clientId || !clientSecret) {
    return undefined;
  }
  return createGmailInboxHost({
    auth: createTauriGmailAuth({
      clientId,
      clientSecret,
      loopback: createTauriLoopbackOAuth(),
      keychain: tauriKeychain,
      fetchFn: tauriFetch,
    }),
    fetchFn: tauriFetch,
    // The Mac app has no Google Calendar grant to share.
    grantShared: async () => false,
  });
}
