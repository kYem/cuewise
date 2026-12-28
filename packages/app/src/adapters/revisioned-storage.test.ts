import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRevisionedStorage, type Revisioned } from './revisioned-storage';
import { strictChromeLocalStorage } from './zustand-chrome-adapter';

describe('createRevisionedStorage', () => {
  it('replaces a stored value it cannot parse', async () => {
    await chrome.storage.local.set({ slice: '{not json' });
    const storage = createRevisionedStorage<Revisioned>(() => strictChromeLocalStorage, vi.fn());

    await storage?.setItem('slice', { state: { revision: 1 } });

    expect(await storage?.getItem('slice')).toEqual({ state: { revision: 1 } });
  });

  describe('when a write fails', () => {
    let removeLockManager: () => void;

    beforeEach(() => {
      vi.useFakeTimers();
      removeLockManager = installLockManagerMock();
    });

    afterEach(() => {
      removeLockManager();
      vi.useRealTimers();
    });

    it('stores the value on a retry', async () => {
      const onSaveFailed = vi.fn();
      const storage = createRevisionedStorage<Revisioned>(
        () => strictChromeLocalStorage,
        onSaveFailed
      );
      vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('disk full'));

      storage?.setItem('slice', { state: { revision: 1 } });
      await vi.advanceTimersByTimeAsync(1_000);

      expect(await storage?.getItem('slice')).toEqual({ state: { revision: 1 } });
      expect(onSaveFailed).not.toHaveBeenCalled();
    });

    it('reports a value it could not store after two retries', async () => {
      const onSaveFailed = vi.fn();
      const storage = createRevisionedStorage<Revisioned>(
        () => strictChromeLocalStorage,
        onSaveFailed
      );
      vi.mocked(chrome.storage.local.set)
        .mockRejectedValueOnce(new Error('disk full'))
        .mockRejectedValueOnce(new Error('disk full'))
        .mockRejectedValueOnce(new Error('disk full'));

      storage?.setItem('slice', { state: { revision: 1 } });
      await vi.advanceTimersByTimeAsync(5_999);
      expect(onSaveFailed).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);

      expect(onSaveFailed).toHaveBeenCalledTimes(1);
    });

    it('does not put an older value back over a newer one', async () => {
      const storage = createRevisionedStorage<Revisioned & { goal: string }>(
        () => strictChromeLocalStorage,
        vi.fn()
      );
      vi.mocked(chrome.storage.local.set)
        .mockRejectedValueOnce(new Error('disk full'))
        .mockRejectedValueOnce(new Error('disk full'));

      storage?.setItem('slice', { state: { revision: 1, goal: 'old' } });
      await vi.advanceTimersByTimeAsync(0);
      storage?.setItem('slice', { state: { revision: 1, goal: 'new' } });
      await vi.advanceTimersByTimeAsync(6_000);

      expect(await storage?.getItem('slice')).toEqual({ state: { revision: 1, goal: 'new' } });
    });
  });
});
