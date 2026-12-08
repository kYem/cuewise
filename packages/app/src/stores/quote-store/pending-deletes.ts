import { assertPersisted, getStorage } from '@cuewise/shared';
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

/** Past the end of the window, so a live page's own timer finishes its delete first. */
export const ABANDONED_AFTER_MS = 5_000;

export function finishAbandonedQuoteDeletes(now = Date.now()): Promise<void> {
  return withCollectionLock('pendingQuoteDeletes', async () => {
    const pending = await readPending();
    const abandoned = Object.entries(pending).filter(
      ([, { dueAt }]) => dueAt + ABANDONED_AFTER_MS <= now
    );
    if (abandoned.length === 0) {
      return;
    }
    for (const [key, { ids }] of abandoned) {
      await deleteQuotes(ids);
      delete pending[key];
    }
    await writePending(pending);
  });
}
