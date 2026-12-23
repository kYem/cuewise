// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

vi.mock('@cuewise/storage', () => ({
  clearDailyBackground: vi.fn(),
  getDailyBackground: vi.fn(),
  setDailyBackground: vi.fn(),
}));
vi.mock('./unsplash', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./unsplash')>()),
  getRandomImageUrl: vi.fn(() => 'https://img/random'),
  loadImageWithFallback: vi.fn(),
  preloadImage: vi.fn(),
}));

import { logger } from '@cuewise/shared';
import { clearDailyBackground, getDailyBackground, setDailyBackground } from '@cuewise/storage';
import { drawnArtUrl } from './drawn-art';
import {
  clearPreloadCache,
  getPreloadedCurrentUrl,
  preloadImages,
  refreshBackground,
  setCustomBackgroundOverride,
} from './image-preload-cache';
import { ImageLoadTimeoutError, loadImageWithFallback, preloadImage } from './unsplash';

const mockGetDaily = getDailyBackground as unknown as Mock;
const mockSetDaily = setDailyBackground as unknown as Mock;
const mockClearDaily = clearDailyBackground as unknown as Mock;
const mockLoadFallback = loadImageWithFallback as unknown as Mock;
const mockPreload = preloadImage as unknown as Mock;

describe('preloadImages daily background', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    mockSetDaily.mockResolvedValue({ success: true });
    mockLoadFallback.mockResolvedValue('https://img/next');
  });

  it('picks and persists a validated image when there is no daily background', async () => {
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback.mockResolvedValue('https://img/valid');

    await preloadImages('nature');

    expect(mockSetDaily).toHaveBeenCalledWith('https://img/valid', 'nature');
    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/valid');
  });

  it('re-picks and re-persists when the stored daily background no longer loads (404)', async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/dead', category: 'nature', date: 'today' });
    mockPreload.mockRejectedValueOnce(new Error('404'));
    mockLoadFallback.mockResolvedValue('https://img/fresh');

    await preloadImages('nature');

    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/fresh');
    expect(mockSetDaily).toHaveBeenCalledWith('https://img/fresh', 'nature');
  });

  it('keeps a stored background that is merely slow, without picking a rival', async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/slow', category: 'nature', date: 'today' });
    mockPreload
      .mockRejectedValueOnce(new ImageLoadTimeoutError())
      .mockResolvedValueOnce('https://img/slow');

    await preloadImages('nature');
    await vi.waitFor(() => expect(mockPreload).toHaveBeenCalledTimes(2));

    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/slow');
    expect(mockLoadFallback).not.toHaveBeenCalled();
    expect(mockSetDaily).not.toHaveBeenCalled();
    expect(mockClearDaily).not.toHaveBeenCalled();
  });

  describe('a stored background that never finishes loading', () => {
    beforeEach(async () => {
      vi.spyOn(logger, 'error').mockImplementation(() => {});
      mockGetDaily.mockResolvedValue({
        url: 'https://img/hung',
        category: 'nature',
        date: 'today',
      });
      mockPreload
        .mockRejectedValueOnce(new ImageLoadTimeoutError())
        .mockRejectedValueOnce(new ImageLoadTimeoutError());

      await preloadImages('nature');
      await vi.waitFor(() => expect(mockClearDaily).toHaveBeenCalled());
    });

    it('is dropped from storage so the next tab re-picks', () => {
      expect(mockClearDaily).toHaveBeenCalledWith('https://img/hung');
    });

    it('is re-resolved on the next call instead of served as verified', async () => {
      mockGetDaily.mockResolvedValue(null);
      mockLoadFallback.mockResolvedValue('https://img/fresh');

      await preloadImages('nature');

      expect(getPreloadedCurrentUrl('nature')).toBe('https://img/fresh');
    });
  });

  describe('a Drawn scene', () => {
    afterEach(() => {
      document.documentElement.classList.remove('dark');
    });

    it('is redrawn when the stored one no longer suits the page', async () => {
      document.documentElement.classList.add('dark');
      mockGetDaily.mockResolvedValue({
        url: drawnArtUrl('purple', 'dusk', 1),
        category: 'drawn',
        date: 'today',
      });
      mockPreload.mockResolvedValue('loaded');

      await preloadImages('drawn');

      expect(getPreloadedCurrentUrl('drawn')).toBe('https://img/next');
    });

    it('is redrawn in the same window once the page turns dark', async () => {
      mockGetDaily.mockResolvedValue(null);
      mockLoadFallback.mockResolvedValueOnce(drawnArtUrl('purple', 'dusk', 1));
      await preloadImages('drawn');

      document.documentElement.classList.add('dark');
      await preloadImages('drawn');

      expect(getPreloadedCurrentUrl('drawn')).toBe('https://img/next');
    });
  });

  it('keeps a valid stored daily background without re-persisting it', async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/good', category: 'nature', date: 'today' });
    mockPreload.mockResolvedValue('https://img/good');

    await preloadImages('nature');

    expect(mockPreload).toHaveBeenCalledWith('https://img/good', 8000);
    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/good');
    expect(mockSetDaily).not.toHaveBeenCalled();
  });

  it('skips re-resolving when already initialized for the same category', async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/good', category: 'nature', date: 'today' });
    mockPreload.mockResolvedValue('https://img/good');

    await preloadImages('nature');
    vi.clearAllMocks();
    await preloadImages('nature');

    expect(mockGetDaily).not.toHaveBeenCalled();
    expect(mockLoadFallback).not.toHaveBeenCalled();
    expect(mockSetDaily).not.toHaveBeenCalled();
  });

  it('does not persist a dead URL when every source fails', async () => {
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback.mockRejectedValue(new Error('all failed'));

    await preloadImages('nature');

    expect(getPreloadedCurrentUrl('nature')).toBeNull();
    expect(mockSetDaily).not.toHaveBeenCalled();
  });

  it('reports a total failure at the shipped log level, since warn is never seen', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback.mockRejectedValue(new Error('all failed'));

    await preloadImages('nature');

    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('No background image could be loaded'),
      expect.anything()
    );
  });
});

describe('refreshBackground', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    mockSetDaily.mockResolvedValue({ success: true });
  });

  it('replaces the stored background with a freshly validated image', async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/today', category: 'nature', date: 'today' });
    mockPreload.mockResolvedValue('https://img/today');
    await preloadImages('nature');
    mockLoadFallback.mockResolvedValue('https://img/chosen');

    const url = await refreshBackground('nature');

    expect(url).toBe('https://img/chosen');
    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/chosen');
    expect(mockSetDaily).toHaveBeenCalledWith('https://img/chosen', 'nature');
  });

  it('ignores the persisted background instead of revalidating it', async () => {
    mockLoadFallback.mockResolvedValue('https://img/chosen');

    await refreshBackground('nature');

    expect(mockGetDaily).not.toHaveBeenCalled();
  });

  it('keeps the current background when no fresh image can be loaded', async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/today', category: 'nature', date: 'today' });
    mockPreload.mockResolvedValue('https://img/today');
    await preloadImages('nature');
    vi.clearAllMocks();
    mockLoadFallback.mockRejectedValue(new Error('all failed'));

    const url = await refreshBackground('nature');

    expect(url).toBeNull();
    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/today');
    expect(mockSetDaily).not.toHaveBeenCalled();
  });
});

describe('custom background override', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
  });

  it("shows the user's own image instead of the curated photo", async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/daily', category: 'nature', date: 'today' });
    mockPreload.mockResolvedValue('https://img/daily');
    await preloadImages('nature');
    setCustomBackgroundOverride('data:image/jpeg;base64,mine');

    expect(getPreloadedCurrentUrl('nature')).toBe('data:image/jpeg;base64,mine');
  });

  it('applies to every category, since a custom image is not category-specific', () => {
    setCustomBackgroundOverride('data:image/jpeg;base64,mine');

    expect(getPreloadedCurrentUrl('ocean')).toBe('data:image/jpeg;base64,mine');
    expect(getPreloadedCurrentUrl('dark')).toBe('data:image/jpeg;base64,mine');
  });

  it('fetches no curated photo while the override is set', async () => {
    setCustomBackgroundOverride('data:image/jpeg;base64,mine');

    await preloadImages('nature');

    expect(mockGetDaily).not.toHaveBeenCalled();
    expect(mockLoadFallback).not.toHaveBeenCalled();
  });

  it('restores the curated rotation once the override is cleared', async () => {
    mockGetDaily.mockResolvedValue({ url: 'https://img/daily', category: 'nature', date: 'today' });
    mockPreload.mockResolvedValue('https://img/daily');
    await preloadImages('nature');
    setCustomBackgroundOverride('data:image/jpeg;base64,mine');

    setCustomBackgroundOverride(null);

    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/daily');
  });
});

describe('concurrent daily resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
    mockGetDaily.mockResolvedValue(null);
  });

  it('resolves once when two callers ask for the same category at the same time', async () => {
    mockLoadFallback.mockResolvedValue('https://img/one');

    await Promise.all([preloadImages('nature'), preloadImages('nature')]);

    // Two resolves would persist two different photos and render different backgrounds.
    expect(mockLoadFallback).toHaveBeenCalledTimes(1);
    expect(mockSetDaily).toHaveBeenCalledTimes(1);
  });

  it('lets a newer category win even when the older resolve finishes last', async () => {
    // The older resolve settling last is the only ordering that exposes the bug: it
    // would write its URL into a cache whose category has already moved on.
    let releaseNature: (url: string) => void = () => undefined;
    mockLoadFallback.mockImplementation((category: string) => {
      if (category === 'nature') {
        return new Promise<string>((resolve) => {
          releaseNature = resolve;
        });
      }
      return Promise.resolve('https://img/ocean');
    });

    const nature = preloadImages('nature');
    const ocean = preloadImages('ocean');
    await ocean;
    releaseNature('https://img/nature');
    await nature;

    expect(getPreloadedCurrentUrl('ocean')).toBe('https://img/ocean');
    expect(mockSetDaily).not.toHaveBeenCalledWith('https://img/nature', 'nature');
  });

  it('does not let a finished resolve unregister a newer one still in flight', async () => {
    // If the finished owner clears the shared slot, the next caller for the still-pending
    // category stops deduping and fetches a second photo for the same day.
    let releaseOcean: (url: string) => void = () => undefined;
    // One shared promise for every ocean call: a duplicate resolve then shows up as an
    // extra call rather than orphaning a promise and hanging the test.
    const oceanPhoto = new Promise<string>((resolve) => {
      releaseOcean = resolve;
    });
    mockLoadFallback.mockImplementation((category: string) =>
      category === 'ocean' ? oceanPhoto : Promise.resolve('https://img/nature')
    );

    const nature = preloadImages('nature');
    const ocean = preloadImages('ocean');
    await nature;

    const joiner = preloadImages('ocean');
    releaseOcean('https://img/ocean');
    await Promise.all([ocean, joiner]);

    expect(mockLoadFallback).toHaveBeenCalledTimes(2);
  });
});

describe('a refresh racing a daily resolve', () => {
  let releaseDaily: (url: string) => void = () => undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseDaily = resolve;
          })
      )
      .mockResolvedValueOnce('https://img/refreshed');
  });

  it('keeps the refreshed photo when the daily resolve lands after the click', async () => {
    const daily = preloadImages('nature');
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(1));
    const refreshed = refreshBackground('nature');
    releaseDaily('https://img/daily');
    await daily;

    await expect(refreshed).resolves.toBe('https://img/refreshed');
    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/refreshed');
  });

  it('persists the refreshed pick last, so the next tab opens on it', async () => {
    const daily = preloadImages('nature');
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(1));
    const refreshed = refreshBackground('nature');
    releaseDaily('https://img/daily');
    await Promise.all([daily, refreshed]);

    expect(mockSetDaily).toHaveBeenLastCalledWith('https://img/refreshed', 'nature');
  });
});

describe('a refresh clicked while callers wait on the daily resolve', () => {
  let releaseDaily: (url: string) => void = () => undefined;
  let releaseRefresh: (url: string) => void = () => undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseDaily = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseRefresh = resolve;
          })
      );
  });

  it('gives the waiting caller the daily photo while the refresh is still loading', async () => {
    const daily = preloadImages('nature');
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(1));
    const seen = preloadImages('nature').then(() => getPreloadedCurrentUrl('nature'));
    const refreshed = refreshBackground('nature');
    releaseDaily('https://img/daily');

    await expect(seen).resolves.toBe('https://img/daily');
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(2));
    releaseRefresh('https://img/refreshed');
    await Promise.all([daily, refreshed]);
  });
});

describe('a refresh that fails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    mockSetDaily.mockResolvedValue({ success: true });
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback
      .mockRejectedValueOnce(new Error('all failed'))
      .mockResolvedValueOnce('https://img/daily');
  });

  it('frees the slot so the next daily resolve runs', async () => {
    await refreshBackground('nature');
    await preloadImages('nature');

    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/daily');
  });
});

describe('a refresh superseded by a category change', () => {
  let releaseRefresh: (url: string) => void = () => undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback.mockImplementation((category: string) => {
      if (category === 'nature') {
        return new Promise<string>((resolve) => {
          releaseRefresh = resolve;
        });
      }
      return Promise.resolve('https://img/ocean');
    });
  });

  it('returns null and leaves the newer category in the cache and storage', async () => {
    const refreshed = refreshBackground('nature');
    await preloadImages('ocean');
    releaseRefresh('https://img/nature');

    await expect(refreshed).resolves.toBeNull();
    expect(getPreloadedCurrentUrl('ocean')).toBe('https://img/ocean');
    expect(mockSetDaily).not.toHaveBeenCalledWith('https://img/nature', 'nature');
  });
});

describe('a category change while a refresh waits on the daily resolve', () => {
  let releaseNature: (url: string) => void = () => undefined;
  let releaseOcean: (url: string) => void = () => undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
    mockGetDaily.mockResolvedValue(null);
    mockLoadFallback.mockImplementation(
      (category: string) =>
        new Promise<string>((resolve) => {
          if (category === 'nature') {
            releaseNature = resolve;
          } else {
            releaseOcean = resolve;
          }
        })
    );
  });

  it('gives up the refresh so the new category still resolves', async () => {
    const nature = preloadImages('nature');
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(1));
    const refreshed = refreshBackground('nature');
    const ocean = preloadImages('ocean');
    const seen = preloadImages('ocean').then(() => getPreloadedCurrentUrl('ocean'));
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(2));
    releaseNature('https://img/nature');
    releaseOcean('https://img/ocean');
    await Promise.all([nature, ocean]);

    await expect(refreshed).resolves.toBeNull();
    await expect(seen).resolves.toBe('https://img/ocean');
    expect(mockLoadFallback).toHaveBeenCalledTimes(2);
  });

  it('keeps the new category in the cache when it lands before the wait ends', async () => {
    const nature = preloadImages('nature');
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(1));
    const refreshed = refreshBackground('nature');
    const ocean = preloadImages('ocean');
    await vi.waitFor(() => expect(mockLoadFallback).toHaveBeenCalledTimes(2));
    releaseOcean('https://img/ocean');
    await ocean;
    releaseNature('https://img/nature');
    await nature;

    await expect(refreshed).resolves.toBeNull();
    expect(getPreloadedCurrentUrl('ocean')).toBe('https://img/ocean');
    expect(mockSetDaily).toHaveBeenLastCalledWith('https://img/ocean', 'ocean');
  });
});

describe('a daily resolve joining a refresh in flight', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
    mockLoadFallback.mockResolvedValue('https://img/refreshed');
  });

  it('waits for the refresh instead of starting a rival pick', async () => {
    await Promise.all([refreshBackground('nature'), preloadImages('nature')]);

    expect(mockGetDaily).not.toHaveBeenCalled();
    expect(mockLoadFallback).toHaveBeenCalledTimes(1);
    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/refreshed');
  });
});

describe('two refreshes in quick succession', () => {
  let releaseFirst: (url: string) => void = () => undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    clearPreloadCache();
    setCustomBackgroundOverride(null);
    mockSetDaily.mockResolvedValue({ success: true });
    mockLoadFallback
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            releaseFirst = resolve;
          })
      )
      .mockResolvedValueOnce('https://img/second');
  });

  it('runs them in order, so the later click ends up on screen', async () => {
    const first = refreshBackground('nature');
    const second = refreshBackground('nature');
    releaseFirst('https://img/first');

    await expect(first).resolves.toBe('https://img/first');
    await expect(second).resolves.toBe('https://img/second');
    expect(getPreloadedCurrentUrl('nature')).toBe('https://img/second');
  });
});
