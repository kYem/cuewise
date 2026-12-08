import { assertPersisted, getStorage, logger } from '@cuewise/shared';
import { withCollectionLock } from '@cuewise/storage';
import { deleteQuotes } from './delete-quotes';

export const PENDING_QUOTE_DELETES_KEY = 'pendingQuoteDeletes';

type PendingDeletes = Record<string, { ids: string[]; dueAt: number }>;

async function readPending(): Promise<PendingDeletes> {
  return (await getStorage().get<PendingDeletes>(PENDING_QUOTE_DELETES_KEY, 'local')) ?? {};
}

async function writePending(pending: PendingDeletes): Promise<void> {
  assertPersisted(await getStorage().set(PENDING_QUOTE_DELETES_KEY, pending, 'local'));
}

/** Records a delete waiting out its undo window, so a closed page does not lose it. */
export function parkQuoteDelete(key: string, ids: string[], dueAt: number): Promise<void> {
  return withCollectionLock('pendingQuoteDeletes', async () => {
    await writePending({ ...(await readPending()), [key]: { ids, dueAt } });
  });
}

/** False when the delete already ran elsewhere, so it can no longer be undone. */
export function unparkQuoteDelete(key: string): Promise<boolean> {
  return withCollectionLock('pendingQuoteDeletes', async () => {
    const pending = await readPending();
    if (!(key in pending)) {
      return false;
    }
    delete pending[key];
    await writePending(pending);
    return true;
  });
}

/** Runs every delete still parked except this page's own, since another page that parked one
 * may have closed. Returns how many failed; those stay parked for the next start. */
export function finishParkedQuoteDeletes(own: ReadonlySet<string>): Promise<number> {
  return withCollectionLock('pendingQuoteDeletes', async () => {
    const pending = await readPending();
    const keys = Object.keys(pending).filter((key) => !own.has(key));
    for (const key of keys) {
      try {
        await deleteQuotes(pending[key].ids);
        delete pending[key];
      } catch (error) {
        logger.error('Could not finish a parked quote delete', error);
      }
    }
    const failed = keys.filter((key) => key in pending).length;
    if (failed < keys.length) {
      await writePending(pending);
    }
    return failed;
  });
}
