import { getStorage } from '@cuewise/shared';
import { PENDING_QUOTE_DELETES_KEY } from '../quote-store/pending-deletes';

export async function parkedKeys(): Promise<string[]> {
  return Object.keys(
    (await getStorage().get<Record<string, unknown>>(PENDING_QUOTE_DELETES_KEY, 'local')) ?? {}
  );
}
