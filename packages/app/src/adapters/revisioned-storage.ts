import { logger } from '@cuewise/shared';
import { createJSONStorage, type PersistStorage, type StateStorage } from 'zustand/middleware';

export interface Revisioned {
  revision: number;
}

/**
 * JSON storage for a slice that several tabs write: a write based on an older revision than the
 * stored one is dropped. The lock spans tabs, so nothing lands between the check and the write, and
 * a read waits for the writes queued before it.
 */
export function createRevisionedStorage<S extends Revisioned>(
  getStorage: () => StateStorage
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

  return {
    ...storage,
    getItem: (name) => withSliceLock(name, async () => storage.getItem(name)),
    setItem: async (name, value) => {
      const writeUnlessOutdated = async () => {
        if ((await storedRevision(name)) <= value.state.revision) {
          await storage.setItem(name, value);
        }
      };
      try {
        await withSliceLock(name, writeUnlessOutdated);
      } catch (error) {
        logger.error(`Could not save ${name}`, error);
      }
    },
  };
}
