import { QUICK_LINKS_MAX } from '@cuewise/shared';
import { getQuickLinksRaw, setQuickLinksRaw } from '@cuewise/storage';
import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { quickLinks } from '../services/__fixtures__/backup.fixtures';
import { openQuickLinksTab } from './__fixtures__/quick-links.fixtures';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('./toast-store', () => ({
  useToastStore: { getState: () => ({ error: toastError }) },
}));

const [first, second] = quickLinks(2);

function refuseNextSave(message: string): void {
  vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error(message));
}

async function storedTitles(): Promise<string[]> {
  return (await getQuickLinksRaw()).map((link) => link.title);
}

describe('Quick Links Store', () => {
  let removeLockManager: () => void;

  beforeEach(async () => {
    removeLockManager = installLockManagerMock();
    await setQuickLinksRaw([first, second]);
    toastError.mockClear();
  });

  afterEach(() => {
    removeLockManager();
  });

  describe('initialize', () => {
    it('loads quick links from storage', async () => {
      const tab = await openQuickLinksTab();

      expect(tab.getState()).toMatchObject({
        quickLinks: [first, second],
        isLoading: false,
        error: null,
      });
    });

    it('reports a list it cannot read', async () => {
      await chrome.storage.local.set({ quickLinks: 'not a list' });

      const tab = await openQuickLinksTab();

      expect(tab.getState().isLoading).toBe(false);
      expect(tab.getState().error).toMatch(/Failed to load/);
    });
  });

  describe('addQuickLink', () => {
    it('normalizes the URL and derives a title when none is given', async () => {
      const tab = await openQuickLinksTab();

      expect(await tab.getState().addQuickLink('', 'github.com')).toBe(true);

      expect((await getQuickLinksRaw())[2]).toMatchObject({
        title: 'github.com',
        url: 'https://github.com/',
      });
    });

    it('keeps an explicit title', async () => {
      const tab = await openQuickLinksTab();

      await tab.getState().addQuickLink('My Repo', 'github.com/kYem');

      expect(tab.getState().quickLinks[2].title).toBe('My Repo');
    });

    it('keeps a link another open tab added', async () => {
      const tab = await openQuickLinksTab();
      const other = await openQuickLinksTab();

      await tab.getState().addQuickLink('Docs', 'docs.example.com');
      await other.getState().addQuickLink('Mail', 'mail.example.com');

      expect(await storedTitles()).toEqual([first.title, second.title, 'Docs', 'Mail']);
      expect(other.getState().quickLinks).toHaveLength(4);
    });

    it('rejects an invalid URL without persisting', async () => {
      const tab = await openQuickLinksTab();

      expect(await tab.getState().addQuickLink('Bad', 'not a url')).toBe(false);

      expect(await getQuickLinksRaw()).toEqual([first, second]);
      expect(toastError).toHaveBeenCalledWith('Enter a valid website address.');
    });

    it('counts links pinned in another tab towards the cap', async () => {
      const tab = await openQuickLinksTab();
      const full = quickLinks(QUICK_LINKS_MAX);
      await setQuickLinksRaw(full);

      expect(await tab.getState().addQuickLink('One More', 'example.com')).toBe(false);

      expect(await getQuickLinksRaw()).toEqual(full);
      expect(toastError).toHaveBeenCalledWith(`You can pin up to ${QUICK_LINKS_MAX} quick links.`);
    });

    it('shows no new link when the save fails', async () => {
      const tab = await openQuickLinksTab();
      refuseNextSave('QUOTA_BYTES quota exceeded');

      expect(await tab.getState().addQuickLink('GitHub', 'github.com')).toBe(false);

      expect(tab.getState().quickLinks).toEqual([first, second]);
      expect(toastError).toHaveBeenCalledWith('Storage is full. Free up some space to continue.');
    });
  });

  describe('updateQuickLink', () => {
    it('updates the title and normalizes a new URL', async () => {
      const tab = await openQuickLinksTab();

      const ok = await tab
        .getState()
        .updateQuickLink(first.id, { title: 'Renamed', url: 'example.com' });

      expect(ok).toBe(true);
      expect(await getQuickLinksRaw()).toEqual([
        { id: first.id, title: 'Renamed', url: 'https://example.com/' },
        second,
      ]);
    });

    it('names a link after its address when the title is cleared', async () => {
      const tab = await openQuickLinksTab();

      await tab.getState().updateQuickLink(first.id, { title: ' ', url: 'example.com' });

      expect(tab.getState().quickLinks[0].title).toBe('example.com');
    });

    it('rejects an invalid URL', async () => {
      const tab = await openQuickLinksTab();

      expect(await tab.getState().updateQuickLink(first.id, { url: 'not a url' })).toBe(false);

      expect(toastError).toHaveBeenCalledWith('Enter a valid website address.');
    });

    it('keeps the old link when the save fails', async () => {
      const tab = await openQuickLinksTab();
      refuseNextSave('QUOTA_BYTES quota exceeded');

      expect(await tab.getState().updateQuickLink(first.id, { title: 'Renamed' })).toBe(false);

      expect(tab.getState().quickLinks).toEqual([first, second]);
      expect(toastError).toHaveBeenCalledWith('Storage is full. Free up some space to continue.');
    });

    it('says so when another tab removed the link', async () => {
      const tab = await openQuickLinksTab();
      await setQuickLinksRaw([second]);

      expect(await tab.getState().updateQuickLink(first.id, { title: 'Renamed' })).toBe(false);

      expect(tab.getState().quickLinks).toEqual([second]);
      expect(toastError).toHaveBeenCalledWith('That quick link was removed in another tab.');
    });
  });

  describe('removeQuickLink', () => {
    it('keeps the link when the save fails', async () => {
      const tab = await openQuickLinksTab();
      refuseNextSave('QUOTA_BYTES quota exceeded');

      expect(await tab.getState().removeQuickLink(first.id)).toBe(false);

      expect(tab.getState().quickLinks).toEqual([first, second]);
      expect(toastError).toHaveBeenCalledWith('Storage is full. Free up some space to continue.');
    });

    it('removes only that link, keeping one another tab added', async () => {
      const tab = await openQuickLinksTab();
      const [, , third] = quickLinks(3);
      await setQuickLinksRaw([first, second, third]);

      expect(await tab.getState().removeQuickLink(first.id)).toBe(true);

      expect(await getQuickLinksRaw()).toEqual([second, third]);
    });
  });
});
