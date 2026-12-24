import { describe, expect, it } from 'vitest';
import { createRevisionedStorage, type Revisioned } from './revisioned-storage';
import { chromeLocalStorage } from './zustand-chrome-adapter';

describe('createRevisionedStorage', () => {
  it('replaces a stored value it cannot parse', async () => {
    await chrome.storage.local.set({ slice: '{not json' });
    const storage = createRevisionedStorage<Revisioned>(() => chromeLocalStorage);

    await storage?.setItem('slice', { state: { revision: 1 } });

    expect(await storage?.getItem('slice')).toEqual({ state: { revision: 1 } });
  });
});
