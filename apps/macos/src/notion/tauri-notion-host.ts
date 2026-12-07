import type { NotionHost } from '@cuewise/app';
import type { KeyValueStore } from '@cuewise/shared';
import { createSessionApiClient } from '@cuewise/sync-client';
import { createTauriConsentWindow } from '../oauth/tauri-consent-window';
import type { OAuthDriver } from '../platform/oauth-driver';

/** Must exactly match an ALLOWED_RETURN_URIS entry on the server. */
export const NOTION_RETURN_URI = 'cuewise://notion';

export interface CreateTauriNotionHostOptions {
  baseUrl: string;
  /** The store the sync engine keeps its session in. */
  keyStore: KeyValueStore;
  /** Built with `NOTION_RETURN_URI` as its callback prefix. */
  oauthDriver: OAuthDriver;
  /** Native http-plugin fetch in Tauri: the production CSP and API CORS block webview fetch. */
  fetchFn?: typeof fetch;
}

/** Notion over the sync engine's session, never clearing it: the engine owns auth loss. */
export function createTauriNotionHost(
  opts: CreateTauriNotionHostOptions
): NotionHost & { cancel(): void } {
  return {
    api: createSessionApiClient(opts),
    ...createTauriConsentWindow(NOTION_RETURN_URI, opts.oauthDriver, 'Notion'),
  };
}
