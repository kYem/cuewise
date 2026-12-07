import { useCallback, useEffect, useRef, useState } from 'react';
import { useToastStore } from '../stores/toast-store';

export const UNDO_WINDOW_MS = 5000;

interface Batch {
  ids: string[];
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Holds a delete on screen for the undo window before committing it. The store write sends sync
 * tombstones, so undo has to happen before the write rather than by re-creating the quotes.
 */
export function useUndoableDelete(commit: (ids: string[]) => Promise<unknown>) {
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());
  const batches = useRef(new Map<number, Batch>());
  const nextKey = useRef(0);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  const settle = useCallback((key: number): string[] | null => {
    const batch = batches.current.get(key);
    if (batch === undefined) {
      return null;
    }
    clearTimeout(batch.timer);
    batches.current.delete(key);
    setPendingIds((prev) => {
      const next = new Set(prev);
      for (const id of batch.ids) {
        next.delete(id);
      }
      return next;
    });
    return batch.ids;
  }, []);

  const remove = useCallback(
    (ids: string[], message: string) => {
      const key = nextKey.current++;
      setPendingIds((prev) => new Set([...prev, ...ids]));
      const timer = setTimeout(() => {
        const settled = settle(key);
        if (settled !== null) {
          void commitRef.current(settled);
        }
      }, UNDO_WINDOW_MS);
      batches.current.set(key, { ids, timer });
      useToastStore.getState().info(message, {
        duration: UNDO_WINDOW_MS,
        action: { label: 'Undo', onClick: () => settle(key) },
      });
    },
    [settle]
  );

  useEffect(
    () => () => {
      for (const batch of batches.current.values()) {
        clearTimeout(batch.timer);
        void commitRef.current(batch.ids);
      }
      batches.current.clear();
    },
    []
  );

  return { pendingIds, remove };
}
