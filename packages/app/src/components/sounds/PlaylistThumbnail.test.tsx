import { DEFAULT_YOUTUBE_PLAYLISTS } from '@cuewise/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlaylistThumbnail } from './PlaylistThumbnail';

describe('PlaylistThumbnail', () => {
  it('shows the fallback once the picture fails to load', () => {
    render(
      <PlaylistThumbnail playlist={DEFAULT_YOUTUBE_PLAYLISTS[0]} fallback={<p>No picture</p>} />
    );

    fireEvent.error(screen.getByRole('presentation'));

    expect(screen.getByText('No picture')).toBeInTheDocument();
  });
});
