import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-shell';
import { isCommandError } from './command-error';
import { OAuthCancelledError } from './oauth-driver';

/** One browser OAuth round-trip through a loopback redirect, for providers that refuse custom schemes. */
export interface LoopbackOAuth {
  /**
   * Opens the URL `buildStartUrl` makes for the loopback redirect URI and resolves with the
   * callback's query. Rejects OAuthCancelledError after cancel(), or on timeout.
   */
  authorize(buildStartUrl: (redirectUri: string) => string): Promise<URLSearchParams>;
  cancel(): void;
}

export function createTauriLoopbackOAuth(): LoopbackOAuth {
  // Latched, since a cancel while the port is still binding has no listener to drop yet.
  let cancelled = false;
  return {
    async authorize(buildStartUrl) {
      cancelled = false;
      const port = await invoke<number>('oauth_loopback_listen');
      if (cancelled) {
        await invoke('oauth_loopback_cancel');
        throw new OAuthCancelledError();
      }
      const waiting = invoke<string>('oauth_loopback_wait');
      try {
        await open(buildStartUrl(`http://127.0.0.1:${port}`));
      } catch (error) {
        await invoke('oauth_loopback_cancel');
        await waiting.catch(() => {});
        throw error;
      }
      try {
        return new URLSearchParams(await waiting);
      } catch (error) {
        if (
          isCommandError(error) &&
          (error.kind === 'loopback_cancelled' || error.kind === 'loopback_timed_out')
        ) {
          throw new OAuthCancelledError();
        }
        throw new Error('Google sign-in did not come back', { cause: error });
      }
    },
    cancel() {
      cancelled = true;
      invoke('oauth_loopback_cancel').catch(() => {});
    },
  };
}
