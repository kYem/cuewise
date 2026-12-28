import { formatTimeRemaining } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { Pause, Play } from 'lucide-react';
import type React from 'react';
import { useSecondsLeft } from '../hooks/useSecondsLeft';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { getSessionLabel } from '../utils/pomodoro-styles';

/**
 * Compact timer rendered inside the Document Picture-in-Picture window. It shares
 * the global pomodoro store with the main app.
 */
export const PomodoroPipWidget: React.FC<{ pipWindow?: Window }> = ({ pipWindow }) => {
  const status = usePomodoroStore((state) => state.status);
  const sessionType = usePomodoroStore((state) => state.sessionType);
  const timeRemaining = useSecondsLeft(pipWindow);
  const pause = usePomodoroStore((state) => state.pause);
  const resume = usePomodoroStore((state) => state.resume);

  const running = status === 'running';

  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-surface px-4 text-primary">
      <span className="text-[11px] font-bold uppercase tracking-widest text-secondary">
        {getSessionLabel(sessionType)}
      </span>
      <span className="font-mono text-5xl font-bold tabular-nums">
        {formatTimeRemaining(timeRemaining)}
      </span>
      {status === 'idle' ? (
        <span className="text-xs text-tertiary">No active session</span>
      ) : (
        <button
          type="button"
          onClick={running ? pause : resume}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors',
            running
              ? 'bg-yellow-500 text-white hover:bg-yellow-600'
              : 'bg-primary-fill text-on-primary-fill hover:bg-primary-fill-hover'
          )}
        >
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {running ? 'Pause' : 'Resume'}
        </button>
      )}
    </div>
  );
};
