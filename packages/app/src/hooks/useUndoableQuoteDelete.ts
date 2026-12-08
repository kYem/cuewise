import { generateId, logger } from '@cuewise/shared';
import { useCallback, useRef } from 'react';
import { create } from 'zustand';
import { parkQuoteDelete, unparkQuoteDelete } from '../stores/quote-store/pending-deletes';
import { useToastStore } from '../stores/toast-store';

export const UNDO_WINDOW_MS = 5000;

interface Batch {
  ids: string[];
  timer: ReturnType<typeof setTimeout>;
  parked: Promise<boolean>;
}

export const usePendingDeletes = create<{ ids: ReadonlySet<string> }>(() => ({ ids: new Set() }));
const batches = new Map<string, Batch>();

function take(key: string): Batch | null {
  const batch = batches.get(key);
  if (batch === undefined) {
    return null;
  }
  clearTimeout(batch.timer);
  batches.delete(key);
  return batch;
}

function park(key: string, ids: string[]): Promise<boolean> {
  return parkQuoteDelete(key, ids).then(
    () => true,
    (error: unknown) => {
      logger.error('Could not park the quote delete; a closed page will lose it', error);
      return false;
    }
  );
}

/** False when a later page already ran the parked delete. */
async function unpark(key: string, parked: Promise<boolean>): Promise<boolean> {
  return !(await parked) || unparkQuoteDelete(key);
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

async function clearParked(key: string, parked: Promise<boolean>): Promise<void> {
  await unpark(key, parked).catch((error: unknown) => {
    logger.error('Deleted the quotes but could not clear their parked record', error);
  });
}

function settle(ids: string[], work: Promise<unknown>): void {
  work
    .finally(() => release(ids))
    .catch((error: unknown) => logger.error('Could not delete the quotes', error));
}

function warnTooLate(): void {
  useToastStore.getState().warning('Too late to undo, already deleted');
}

async function goAheadWithDelete(error: unknown, commit: () => Promise<boolean>): Promise<void> {
  logger.error('Could not undo the delete', error);
  if (await commit()) {
    useToastStore.getState().warning('Could not undo, the delete went ahead');
  }
}

/** Undo has to land before the write: the store write sends sync tombstones, so re-creating
 * the quotes afterwards would not bring them back on other devices. */
export function useUndoableQuoteDelete(commit: (ids: string[]) => Promise<boolean>) {
  const pendingIds = usePendingDeletes((state) => state.ids);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const remove = useCallback((ids: string[], message: string) => {
    const key = generateId();
    usePendingDeletes.setState((state) => ({ ids: new Set([...state.ids, ...ids]) }));
    const timer = setTimeout(() => {
      const batch = take(key);
      if (batch === null) {
        return;
      }
      settle(
        batch.ids,
        commitRef
          .current(batch.ids)
          .then((deleted) => (deleted ? clearParked(key, batch.parked) : undefined))
      );
    }, UNDO_WINDOW_MS);
    batches.set(key, { ids, timer, parked: park(key, ids) });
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
          settle(
            batch.ids,
            unpark(key, batch.parked).then(
              (cancelled) => {
                if (!cancelled) {
                  warnTooLate();
                }
              },
              (error: unknown) => goAheadWithDelete(error, () => commitRef.current(batch.ids))
            )
          );
        },
      },
    });
  }, []);

  return { pendingIds, remove };
}
