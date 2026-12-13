import {
  INBOX_SOUNDS,
  type InboxSoundType,
  NOTIFICATION_SOUNDS,
  type NotificationSoundType,
} from '@cuewise/shared';
import { Play } from 'lucide-react';
import { previewInboxSound, previewSound } from '../../utils/sounds';

const toOptions = (sounds: Record<string, string>) =>
  Object.entries(sounds).map(([value, label]) => ({ value, label }));

export const SOUND_OPTIONS = toOptions(NOTIFICATION_SOUNDS);
export const INBOX_SOUND_OPTIONS = toOptions(INBOX_SOUNDS);

export function PlayButton({
  sound,
  context,
}: {
  sound: string;
  context: 'start' | 'completion' | 'inbox';
}) {
  const disabled = sound === 'none';
  const preview = () => {
    if (context === 'inbox') {
      previewInboxSound(sound as InboxSoundType);
    } else {
      previewSound(sound as NotificationSoundType, context);
    }
  };
  return (
    <button
      type="button"
      title="Preview sound"
      disabled={disabled}
      onClick={preview}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-primary transition-colors hover:bg-surface-variant disabled:opacity-40 disabled:hover:bg-surface"
    >
      <Play className="h-4 w-4" />
    </button>
  );
}
