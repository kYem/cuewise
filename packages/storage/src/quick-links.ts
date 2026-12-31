import { type QuickLink, quickLinkSchema, STORAGE_KEYS } from '@cuewise/shared';
import {
  keepValidListItems,
  type StorageResult,
  setInStorage,
  setValidatedListInStorage,
} from './chrome-storage';
import { withCollectionLock } from './collection-lock';
import { getListRaw } from './raw-list';
import { getStorageArea } from './settings';

/** Raw-then-validate for the same reason as getGoals. */
export async function getQuickLinks(): Promise<QuickLink[]> {
  const area = await getStorageArea();
  const raw = await getListRaw<unknown>(STORAGE_KEYS.QUICK_LINKS, area);
  return keepValidListItems<QuickLink>(raw, quickLinkSchema, STORAGE_KEYS.QUICK_LINKS, area);
}

export async function setQuickLinks(links: QuickLink[]): Promise<StorageResult> {
  const area = await getStorageArea();
  return setValidatedListInStorage(STORAGE_KEYS.QUICK_LINKS, links, quickLinkSchema, area);
}

/** Changes the quick links, reading inside the lock. See `updateGoals` for why. */
export async function updateQuickLinks(
  mutate: (links: QuickLink[]) => QuickLink[]
): Promise<{ result: StorageResult; links: QuickLink[] }> {
  return withCollectionLock('quickLinks', async () => {
    const links = mutate(await getQuickLinks());
    return { result: await setQuickLinks(links), links };
  });
}

export async function getQuickLinksRaw(): Promise<QuickLink[]> {
  return getListRaw<QuickLink>(STORAGE_KEYS.QUICK_LINKS, await getStorageArea());
}

export async function setQuickLinksRaw(links: QuickLink[]): Promise<StorageResult> {
  return setInStorage(STORAGE_KEYS.QUICK_LINKS, links, await getStorageArea());
}
