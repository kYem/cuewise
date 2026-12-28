import type { YoutubePlaylist } from '@cuewise/shared';
import type React from 'react';
import { useState } from 'react';

interface PlaylistThumbnailProps {
  playlist: YoutubePlaylist;
  fallback: React.ReactNode;
}

export const PlaylistThumbnail: React.FC<PlaylistThumbnailProps> = ({ playlist, fallback }) => {
  const [failedUrl, setFailedUrl] = useState<string>();
  const { thumbnailUrl } = playlist;

  if (!thumbnailUrl || thumbnailUrl === failedUrl) {
    return fallback;
  }

  return (
    <img
      src={thumbnailUrl}
      alt=""
      className="w-full h-full object-cover"
      onError={() => setFailedUrl(thumbnailUrl)}
    />
  );
};
