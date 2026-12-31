import { createSelectorMock } from '@cuewise/test-utils';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSoundsStore } from '../../stores/sounds-store';
import { YouTubeTab } from './YouTubeTab';

vi.mock('../../stores/sounds-store', () => ({ useSoundsStore: vi.fn() }));

async function submitPlaylist(added: boolean) {
  vi.mocked(useSoundsStore).mockImplementation(
    createSelectorMock({
      playlists: [],
      addCustomPlaylist: vi.fn().mockResolvedValue(added),
    })
  );
  render(<YouTubeTab />);
  fireEvent.click(screen.getByRole('button', { name: 'Add Custom Playlist' }));
  fireEvent.change(screen.getByPlaceholderText('YouTube playlist URL'), {
    target: { value: 'https://youtube.com/playlist?list=PL123' },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add Playlist' }));
  });
}

describe('YouTubeTab', () => {
  it('keeps what you typed when the playlist could not be added', async () => {
    await submitPlaylist(false);

    expect(screen.getByPlaceholderText('YouTube playlist URL')).toHaveValue(
      'https://youtube.com/playlist?list=PL123'
    );
  });

  it('closes the form once the playlist is added', async () => {
    await submitPlaylist(true);

    expect(screen.queryByPlaceholderText('YouTube playlist URL')).not.toBeInTheDocument();
  });
});
