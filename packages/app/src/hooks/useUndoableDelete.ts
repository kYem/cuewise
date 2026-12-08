import { getQuoteDeleteQueue, logger } from '@cuewise/shared';
import { useCallback, useRef } from 'react';
import { create } from 'zustand';
import { useToastStore } from '../stores/toast-store';

export const UNDO_WINDOW_MS = 5000;

interface Batch {
  ids: string[];
  timer: ReturnType<typeof setTimeout>;
}

// Module-level so every view hides the same pending ids, and Undo works after the view unmounts.
export const usePendingDeletes = create<{ ids: ReadonlySet<string> }>(() => ({ ids: new Set() }));
const batches = new Map<string, Batch>();

function take(key: string): string[] | null {
  const batch = batches.get(key);
  if (batch === undefined) {
    return null;
  }
  clearTimeout(batch.timer);
  batches.delete(key);
  return batch.ids;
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

function warnTooLate(): void {
  useToastStore.getState().warning('Too late to undo, already deleted');
}

function finishDeleteUndoCouldNotCancel(error: unknown, commit: () => Promise<unknown>) {
  logger.error('Could not undo the delete', error);
  useToastStore.getState().warning('Could not undo, the delete went ahead');
  return commit();
}

/** Undo has to land before the write: the store write sends sync tombstones, so re-creating
 * the quotes afterwards would not bring them back on other devices. */
export function useUndoableDelete(commit: (ids: string[]) => Promise<unknown>) {
  const pendingIds = usePendingDeletes((state) => state.ids);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const remove = useCallback((ids: string[], message: string) => {
    const key = crypto.randomUUID();
    const queue = getQuoteDeleteQueue();
    usePendingDeletes.setState((state) => ({ ids: new Set([...state.ids, ...ids]) }));
    const timer = setTimeout(() => {
      const taken = take(key);
      if (taken === null) {
        return;
      }
      queue
        .claim(key)
        .catch((error: unknown) => {
          logger.warn('Could not claim a pending quote delete, running it here', { error });
          return true;
        })
        .then((claimed) => (claimed ? commitRef.current(taken) : undefined))
        .finally(() => release(taken))
        .catch((error: unknown) => logger.error('Could not delete the quotes', error));
    }, UNDO_WINDOW_MS);
    batches.set(key, { ids, timer });
    queue.schedule(key, ids, Date.now() + UNDO_WINDOW_MS);
    useToastStore.getState().info(message, {
      duration: UNDO_WINDOW_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          const taken = take(key);
          if (taken === null) {
            warnTooLate();
            return;
          }
          queue
            .claim(key)
            .then(
              (claimed) => {
                if (!claimed) {
                  warnTooLate();
                }
              },
              (error: unknown) =>
                finishDeleteUndoCouldNotCancel(error, () => commitRef.current(taken))
            )
            .finally(() => release(taken))
            .catch((error: unknown) => logger.error('Could not delete the quotes', error));
        },
      },
    });
  }, []);

  return { pendingIds, remove };
}
