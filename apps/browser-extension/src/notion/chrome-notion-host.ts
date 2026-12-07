import type { NotionHost } from '@cuewise/app';
import { getStorage } from '@cuewise/shared';
import { ApiClient, SessionManager } from '@cuewise/sync-client';
import { createChromeConsentWindow } from '../oauth/chrome-consent-window';

/**
 * The page realm's own client, over the session the worker's sync engine keeps in storage. It never
 * clears that session: a 401 here is shown, and the engine finds its own auth loss next cycle.
 */
export function createChromeNotionHost(baseUrl: string): NotionHost {
  const api = new ApiClient({
    baseUrl,
    getToken: () => new SessionManager(getStorage()).getToken(),
  });
  return { api, ...createChromeConsentWindow('notion', 'Notion') };
}
