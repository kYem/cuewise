import { logger } from '@cuewise/shared';
import { useCallback, useRef } from 'react';
import { create } from 'zustand';
import { parkQuoteDelete, unparkQuoteDelete } from '../stores/quote-store/pending-deletes';
import { useToastStore } from '../stores/toast-store';

export const UNDO_WINDOW_MS = 5000;

interface Batch {
  ids: string[];
  timer: ReturnType<typeof setTimeout>;
  parked: Promise<boolean>;
  taken: boolean;
}

// Module-level so every view hides the same pending ids, and Undo works after the view unmounts.
export const usePendingDeletes = create<{ ids: ReadonlySet<string> }>(() => ({ ids: new Set() }));
const batches = new Map<string, Batch>();

/** Includes a batch whose Undo or timer is still settling, so no other view runs it meanwhile. */
export function ownParkedDeleteKeys(): ReadonlySet<string> {
  return new Set(batches.keys());
}

function take(key: string): Batch | null {
  const batch = batches.get(key);
  if (batch === undefined || batch.taken) {
    return null;
  }
  clearTimeout(batch.timer);
  batch.taken = true;
  return batch;
}

function settle(key: string, batch: Batch): void {
  batches.delete(key);
  release(batch.ids);
}

function park(key: string, ids: string[]): Promise<boolean> {
  return parkQuoteDelete(key, ids, Date.now() + UNDO_WINDOW_MS).then(
    () => true,
    (error: unknown) => {
      logger.warn('Could not park the quote delete; a closed page will lose it', { error });
      return false;
    }
  );
}

/** False when a later page already ran the parked delete. */
async function unpark(key: string, batch: Batch): Promise<boolean> {
  return !(await batch.parked) || unparkQuoteDelete(key);
}

function release(ids: string[]): void {
  usePendingDeletes.setState((state) => {
    const next = new Set(state.ids);
    for (const id of ids) {
      next.delete(id);
    }
    return { ids: next };
  });
}

async function clearParked(key: string, batch: Batch): Promise<void> {
  await unpark(key, batch).catch((error: unknown) => {
    logger.warn('Deleted the quotes but could not clear their parked record', { error });
  });
}

function warnTooLate(): void {
  useToastStore.getState().warning('Too late to undo, already deleted');
}

/** The parked record may still be there for the next page to run, so finish it now. */
function goAheadWithDelete(error: unknown, commit: () => Promise<boolean>): Promise<boolean> {
  logger.error('Could not undo the delete', error);
  useToastStore.getState().warning('Could not undo, the delete went ahead');
  return commit();
}

/** Undo has to land before the write: the store write sends sync tombstones, so re-creating
 * the quotes afterwards would not bring them back on other devices. */
export function useUndoableDelete(commit: (ids: string[]) => Promise<boolean>) {
  const pendingIds = usePendingDeletes((state) => state.ids);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const remove = useCallback((ids: string[], message: string) => {
    const key = crypto.randomUUID();
    usePendingDeletes.setState((state) => ({ ids: new Set([...state.ids, ...ids]) }));
    const timer = setTimeout(() => {
      const batch = take(key);
      if (batch === null) {
        return;
      }
      commitRef
        .current(batch.ids)
        .then((deleted) => (deleted ? clearParked(key, batch) : undefined))
        .finally(() => settle(key, batch))
        .catch((error: unknown) => logger.error('Could not delete the quotes', error));
    }, UNDO_WINDOW_MS);
    batches.set(key, { ids, timer, parked: park(key, ids), taken: false });
    useToastStore.getState().info(message, {
      duration: UNDO_WINDOW_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          const batch = take(key);
          if (batch === null) {
            warnTooLate();
            return;
          }
          unpark(key, batch)
            .then(
              (cancelled) => {
                if (!cancelled) {
                  warnTooLate();
                }
              },
              (error: unknown) => goAheadWithDelete(error, () => commitRef.current(batch.ids))
            )
            .finally(() => settle(key, batch))
            .catch((error: unknown) => logger.error('Could not delete the quotes', error));
        },
      },
    });
  }, []);

  return { pendingIds, remove };
}
