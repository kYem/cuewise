import { logger } from '@cuewise/shared';
import { useCallback, useRef } from 'react';
import { create } from 'zustand';
import { useToastStore } from '../stores/toast-store';

export const UNDO_WINDOW_MS = 5000;

interface Batch {
  ids: string[];
  timer: ReturnType<typeof setTimeout>;
}

// Module-level so every view hides the same pending ids, and the timers outlive the page.
export const usePendingDeletes = create<{ ids: ReadonlySet<string> }>(() => ({ ids: new Set() }));
const batches = new Map<number, Batch>();
let nextKey = 0;

function take(key: number): string[] | null {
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

/** Undo has to land before the write: the store write sends sync tombstones, so re-creating
 * the quotes afterwards would not bring them back on other devices. */
export function useUndoableDelete(commit: (ids: string[]) => Promise<unknown>) {
  const pendingIds = usePendingDeletes((state) => state.ids);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const remove = useCallback((ids: string[], message: string) => {
    const key = nextKey++;
    usePendingDeletes.setState((state) => ({ ids: new Set([...state.ids, ...ids]) }));
    const timer = setTimeout(() => {
      const taken = take(key);
      if (taken === null) {
        return;
      }
      commitRef
        .current(taken)
        .finally(() => release(taken))
        .catch((error: unknown) => logger.error('Could not delete the quotes', error));
    }, UNDO_WINDOW_MS);
    batches.set(key, { ids, timer });
    useToastStore.getState().info(message, {
      duration: UNDO_WINDOW_MS,
      action: {
        label: 'Undo',
        onClick: () => {
          const taken = take(key);
          if (taken === null) {
            useToastStore.getState().warning('Too late to undo, already deleted');
            return;
          }
          release(taken);
        },
      },
    });
  }, []);

  return { pendingIds, remove };
}
