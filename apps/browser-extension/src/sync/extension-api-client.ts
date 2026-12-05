import { getStorage } from '@cuewise/shared';
import { type ApiClient, createSessionApiClient } from '@cuewise/sync-client';

/** A Cuewise API client on this extension context's session key. */
export function createExtensionApiClient(baseUrl: string): ApiClient {
  return createSessionApiClient({ baseUrl, keyStore: getStorage() });
}
