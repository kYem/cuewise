import { logger } from '@cuewise/shared';
import { createJSONStorage, type PersistStorage, type StateStorage } from 'zustand/middleware';

export interface Revisioned {
  revision: number;
}

/**
 * JSON storage for a slice that several tabs write: a write based on an older revision than the
 * stored one is dropped. The lock spans tabs, so nothing lands between the check and the write.
 */
export function createRevisionedStorage<S extends Revisioned>(
  getStorage: () => StateStorage
): PersistStorage<S> | undefined {
  const storage = createJSONStorage<S>(getStorage);
  if (!storage) {
    return undefined;
  }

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
    setItem: async (name, value) => {
      const writeUnlessOutdated = async () => {
        if ((await storedRevision(name)) <= value.state.revision) {
          await storage.setItem(name, value);
        }
      };
      try {
        if (typeof navigator !== 'undefined' && navigator.locks) {
          await navigator.locks.request(`cuewise:persist:${name}`, writeUnlessOutdated);
        } else {
          await writeUnlessOutdated();
        }
      } catch (error) {
        logger.error(`Could not save ${name}`, error);
      }
    },
  };
}
