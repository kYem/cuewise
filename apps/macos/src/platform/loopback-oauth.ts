import { logger } from '@cuewise/shared';
import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-shell';
import { isCommandError } from './command-error';
import { OAuthCancelledError } from './oauth-driver';

/** One browser OAuth round-trip through a loopback redirect, for providers that refuse custom schemes. */
export interface LoopbackOAuth {
  /**
   * Opens the URL `buildStartUrl` makes for the loopback redirect URI and resolves with the
   * callback's query. Rejects OAuthCancelledError after cancel() or on timeout; an aborted
   * `signal` only stops the browser opening.
   */
  authorize(
    buildStartUrl: (redirectUri: string) => string,
    signal?: AbortSignal
  ): Promise<URLSearchParams>;
  cancel(): void;
}

export function createTauriLoopbackOAuth(): LoopbackOAuth {
  return {
    async authorize(buildStartUrl, signal) {
      if (signal?.aborted) {
        throw new OAuthCancelledError();
      }
      const port = await invoke<number>('oauth_loopback_listen');
      // A cancel while the port was binding found no listener to drop.
      if (signal?.aborted) {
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
      invoke('oauth_loopback_cancel').catch((error: unknown) => {
        logger.warn('Could not cancel the Gmail sign-in listener', { error });
      });
    },
  };
}
