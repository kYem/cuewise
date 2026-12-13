import { INBOX_SOUNDS, NOTIFICATION_SOUNDS } from '@cuewise/shared';
import { Play } from 'lucide-react';

const toOptions = <K extends string>(sounds: Record<K, string>) =>
  (Object.entries(sounds) as [K, string][]).map(([value, label]) => ({ value, label }));

export const SOUND_OPTIONS = toOptions(NOTIFICATION_SOUNDS);
export const INBOX_SOUND_OPTIONS = toOptions(INBOX_SOUNDS);

export function PlayButton({ sound, onPlay }: { sound: string; onPlay: () => void }) {
  return (
    <button
      type="button"
      title="Preview sound"
      disabled={sound === 'none'}
      onClick={onPlay}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-primary transition-colors hover:bg-surface-variant disabled:opacity-40 disabled:hover:bg-surface"
    >
      <Play className="h-4 w-4" />
    </button>
  );
}
