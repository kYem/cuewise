import { getStorage } from '@cuewise/shared';
import { type ApiClient, createSessionApiClient } from '@cuewise/sync-client';

export function createExtensionApiClient(baseUrl: string): ApiClient {
  return createSessionApiClient({ baseUrl, keyStore: getStorage() });
}
