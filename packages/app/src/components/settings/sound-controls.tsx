import { NOTIFICATION_SOUNDS, type NotificationSoundType } from '@cuewise/shared';
import { Play } from 'lucide-react';
import { previewSound } from '../../utils/sounds';

export const SOUND_OPTIONS = Object.entries(NOTIFICATION_SOUNDS).map(([value, label]) => ({
  value,
  label,
}));

export function PlayButton({ sound, context }: { sound: string; context: 'start' | 'completion' }) {
  const disabled = sound === 'none';
  return (
    <button
      type="button"
      title="Preview sound"
      disabled={disabled}
      onClick={() => previewSound(sound as NotificationSoundType, context)}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-primary transition-colors hover:bg-surface-variant disabled:opacity-40 disabled:hover:bg-surface"
    >
      <Play className="h-4 w-4" />
    </button>
  );
}
