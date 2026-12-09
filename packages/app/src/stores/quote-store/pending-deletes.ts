import { assertPersisted, getStorage, logger } from '@cuewise/shared';
import { type CollectionLock, withCollectionLock } from '@cuewise/storage';
import { deleteQuotes } from './delete-quotes';

export const PENDING_QUOTE_DELETES_KEY = 'pendingQuoteDeletes' satisfies CollectionLock;

type PendingDeletes = Record<string, { ids: string[] }>;

async function readPending(): Promise<PendingDeletes> {
  const stored = await getStorage().getMany([PENDING_QUOTE_DELETES_KEY], 'local');
  const slot = stored?.[PENDING_QUOTE_DELETES_KEY];
  if (stored === null || slot?.readable === false) {
    throw new Error('Could not read the parked quote deletes');
  }
  return slot !== undefined && typeof slot.value === 'object' && slot.value !== null
    ? (slot.value as PendingDeletes)
    : {};
}

async function writePending(pending: PendingDeletes): Promise<void> {
  assertPersisted(await getStorage().set(PENDING_QUOTE_DELETES_KEY, pending, 'local'));
}

/** Records a delete waiting out its undo window, so a closed page does not lose it. */
export function parkQuoteDelete(key: string, ids: string[]): Promise<void> {
  return withCollectionLock(PENDING_QUOTE_DELETES_KEY, async () => {
    await writePending({ ...(await readPending()), [key]: { ids } });
  });
}

/** False when the delete already ran elsewhere, so it can no longer be undone. */
export function unparkQuoteDelete(key: string): Promise<boolean> {
  return withCollectionLock(PENDING_QUOTE_DELETES_KEY, async () => {
    const pending = await readPending();
    if (!(key in pending)) {
      return false;
    }
    delete pending[key];
    await writePending(pending);
    return true;
  });
}

/** Runs every parked delete, since the page that parked one may have closed. Returns how many
 * failed; those stay parked for the next start. */
export function finishParkedQuoteDeletes(): Promise<number> {
  return withCollectionLock(PENDING_QUOTE_DELETES_KEY, async () => {
    const pending = await readPending();
    const keys = Object.keys(pending);
    let failed = 0;
    for (const key of keys) {
      try {
        await deleteQuotes(pending[key].ids);
        delete pending[key];
      } catch (error) {
        failed += 1;
        logger.error('Could not finish a parked quote delete', error);
      }
    }
    if (failed < keys.length) {
      await writePending(pending);
    }
    return failed;
  });
}
