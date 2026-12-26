import { formatTimeRemaining } from '@cuewise/shared';
import { cn } from '@cuewise/ui';
import { Pause, Play } from 'lucide-react';
import type React from 'react';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { getSessionLabel } from '../utils/pomodoro-styles';
import { PomodoroPipButton } from './PomodoroPipButton';

const RING_RADIUS = 6.5;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

function RemainingRing({ fraction }: { fraction: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      className="h-4 w-4 -rotate-90 text-primary-600"
    >
      <circle cx={8} cy={8} r={RING_RADIUS} className="opacity-25" />
      <circle
        data-testid="remaining-ring"
        cx={8}
        cy={8}
        r={RING_RADIUS}
        strokeDasharray={RING_LENGTH}
        strokeDashoffset={RING_LENGTH * (1 - fraction)}
        className="transition-[stroke-dashoffset] duration-1000 ease-linear"
      />
    </svg>
  );
}

export const ActivePomodoroWidget: React.FC = () => {
  const { status, sessionType, timeRemaining, totalTime, pause, resume } = usePomodoroStore();

  // Only show when there's an active session
  if (status === 'idle') {
    return null;
  }

  const handleTogglePause = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent navigation to Pomodoro page
    if (status === 'running') {
      pause();
    } else {
      resume();
    }
  };

  const handleNavigateToPomodoro = () => {
    window.location.hash = 'pomodoro';
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleNavigateToPomodoro();
    }
  };

  const sessionLabel = getSessionLabel(sessionType);

  return (
    // biome-ignore lint/a11y/useSemanticElements: Container has nested button, cannot use button element
    <div
      role="button"
      tabIndex={0}
      onClick={handleNavigateToPomodoro}
      onKeyDown={handleKeyDown}
      className={cn(
        'group relative flex items-center gap-2 px-3 py-1.5 rounded-full shadow-md hover:shadow-lg transition-all cursor-pointer',
        'bg-surface/80 backdrop-blur-sm border border-primary-600'
      )}
      title={`${sessionLabel} session in progress - Click to view`}
    >
      <RemainingRing fraction={totalTime > 0 ? timeRemaining / totalTime : 0} />

      <span className="text-base font-bold text-primary tabular-nums">
        {formatTimeRemaining(timeRemaining)}
      </span>

      <button
        type="button"
        onClick={handleTogglePause}
        onKeyDown={(e) => e.stopPropagation()} // don't let Enter/Space also navigate
        className={cn(
          'p-1 rounded-full transition-all hover:scale-110',
          status === 'running'
            ? 'bg-orange-500 text-white hover:bg-orange-600'
            : 'bg-primary-fill text-on-primary-fill hover:bg-primary-fill-hover'
        )}
        title={status === 'running' ? 'Pause timer' : 'Resume timer'}
      >
        {status === 'running' ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
      </button>

      <PomodoroPipButton
        className="p-1 rounded-full text-primary-600 transition-all hover:scale-110 hover:bg-primary-600/10"
        iconClassName="w-3.5 h-3.5"
      />
    </div>
  );
};
