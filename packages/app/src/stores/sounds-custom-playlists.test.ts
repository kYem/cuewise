// @vitest-environment jsdom
import { getCustomYoutubePlaylists } from '@cuewise/storage';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as player from '../services/youtube-player';
import { useSoundsStore } from './sounds-store';

const toast = vi.hoisted(() => ({
  error: vi.fn(),
  info: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
}));
vi.mock('./toast-store', () => ({ useToastStore: { getState: () => toast } }));

const PLAYLIST_URL = 'https://youtube.com/playlist?list=PL123';

function refusePlaylistSaves(): void {
  const set = vi.mocked(chrome.storage.local.set);
  const save = set.getMockImplementation() as (items: object) => Promise<void>;
  set.mockImplementation((items) =>
    'customYoutubePlaylists' in items
      ? Promise.reject(new Error('QUOTA_BYTES quota exceeded'))
      : save(items)
  );
}

describe('custom playlists when storage is full', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(player, 'fetchPlaylistMetadata').mockResolvedValue(null);
  });

  afterEach(() => {
    useSoundsStore.setState(useSoundsStore.getInitialState());
  });

  it('reports a playlist it could not add', async () => {
    refusePlaylistSaves();

    await useSoundsStore.getState().addCustomPlaylist(PLAYLIST_URL, 'Focus');

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Storage is full. Free up some space to continue.');
    expect(useSoundsStore.getState().playlists.some((p) => p.isCustom)).toBe(false);
  });

  it('keeps a playlist it could not remove', async () => {
    await useSoundsStore.getState().addCustomPlaylist(PLAYLIST_URL, 'Focus');
    const [added] = await getCustomYoutubePlaylists();
    refusePlaylistSaves();
    toast.success.mockClear();

    await useSoundsStore.getState().removeCustomPlaylist(added.id);

    expect(toast.success).not.toHaveBeenCalled();
    expect(useSoundsStore.getState().playlists).toContainEqual(added);
  });
});
