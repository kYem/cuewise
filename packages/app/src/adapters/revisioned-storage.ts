import { logger } from '@cuewise/shared';
import {
  createJSONStorage,
  type PersistStorage,
  type StateStorage,
  type StorageValue,
} from 'zustand/middleware';

const RETRY_DELAYS_MS = [1_000, 5_000];

export interface Revisioned {
  revision: number;
}

/**
 * JSON storage for a slice several tabs write: a write based on an older revision is dropped.
 * One lock spans the tabs, so a read waits for the writes queued before it. A failed write is
 * retried unless a newer one has replaced it; `onSaveFailed` runs once the retries are used up.
 */
export function createRevisionedStorage<S extends Revisioned>(
  getStorage: () => StateStorage,
  onSaveFailed: () => void
): PersistStorage<S> | undefined {
  const storage = createJSONStorage<S>(getStorage);
  if (!storage) {
    return undefined;
  }

  const withSliceLock = <T>(name: string, access: () => Promise<T>): Promise<T> =>
    typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request(`cuewise:persist:${name}`, access)
      : access();

  const storedRevision = async (name: string): Promise<number> => {
    try {
      return (await storage.getItem(name))?.state.revision ?? 0;
    } catch (error) {
      logger.error(`Could not read the stored revision of ${name}; overwriting it`, error);
      return 0;
    }
  };

  let newest: StorageValue<S> | undefined;

  return {
    ...storage,
    getItem: (name) => withSliceLock(name, async () => storage.getItem(name)),
    setItem: async (name, value) => {
      const writeUnlessOutdated = async (isRetry: boolean) => {
        const stored = await storedRevision(name);
        // By the time of a retry, an equal revision is a later change made in another tab.
        if (stored < value.state.revision || (!isRetry && stored === value.state.revision)) {
          await storage.setItem(name, value);
        }
      };
      newest = value;
      for (const delay of [0, ...RETRY_DELAYS_MS]) {
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        if (newest !== value) {
          return;
        }
        try {
          await withSliceLock(name, () => writeUnlessOutdated(delay > 0));
          return;
        } catch (error) {
          logger.error(`Could not save ${name}`, error);
        }
      }
      if (newest === value) {
        onSaveFailed();
      }
    },
  };
}
