import { formatElapsedTime, formatTimeRemaining } from '@cuewise/shared';
import { useShallow } from 'zustand/react/shallow';
import { countsUp, stoppedAtLimit } from '../stores/pomodoro-session-end';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { useSecondsLeft } from './useSecondsLeft';

/** What the focus timer's clock shows. Takes the window it is shown in, as useSecondsLeft does. */
export function useTimerClock(shownIn?: Parameters<typeof useSecondsLeft>[0]) {
  const left = useSecondsLeft(shownIn);
  const timer = usePomodoroStore(
    useShallow((state) => ({
      totalTime: state.totalTime,
      countsUp: countsUp(state),
      stoppedAtLimit: stoppedAtLimit(state),
    }))
  );
  const seconds = timer.countsUp ? timer.totalTime - left : left;
  return {
    seconds,
    label: timer.countsUp ? formatElapsedTime(seconds) : formatTimeRemaining(seconds),
    countsUp: timer.countsUp,
    stoppedAtLimit: timer.stoppedAtLimit,
  };
}
