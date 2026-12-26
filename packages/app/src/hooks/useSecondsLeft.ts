import { useEffect, useReducer } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { secondsLeft, timerEndsAt } from '../stores/pomodoro-session-end';
import { usePomodoroStore } from '../stores/pomodoro-store';

/**
 * Seconds left on the focus timer, re-read as each second turns over. Pass the window the time is
 * shown in when it isn't the page's own: Chrome slows the timers of a hidden page.
 */
export function useSecondsLeft(
  shownIn: Pick<Window, 'setTimeout' | 'clearTimeout'> = window
): number {
  const timer = usePomodoroStore(
    useShallow((state) => ({
      status: state.status,
      timeRemaining: state.timeRemaining,
      lastTickTime: state.lastTickTime,
    }))
  );
  const endsAt = timerEndsAt(timer);
  const [, showNextSecond] = useReducer((shown: number) => shown + 1, 0);

  useEffect(() => {
    if (endsAt === null) {
      return;
    }
    let timeout: number;
    const schedule = () => {
      const left = endsAt - Date.now();
      if (left <= 0) {
        return;
      }
      timeout = shownIn.setTimeout(
        () => {
          showNextSecond();
          schedule();
        },
        left % 1000 || 1000
      );
    };
    schedule();
    return () => shownIn.clearTimeout(timeout);
  }, [endsAt, shownIn]);

  return secondsLeft(timer, Date.now());
}
