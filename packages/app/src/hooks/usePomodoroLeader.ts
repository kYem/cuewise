import { createLogger, LogLevel } from '@cuewise/shared';
import { useEffect } from 'react';
import { timerEndsAt } from '../stores/pomodoro-session-end';
import { usePomodoroStore } from '../stores/pomodoro-store';

const logger = createLogger({
  prefix: '[PomodoroLeader]',
  // Private instance — the global configureLogger() the test setup silences
  // doesn't reach it, so gate it off under vitest directly.
  enabled: !import.meta.env.TEST,
  minLevel: import.meta.env.DEV ? LogLevel.DEBUG : LogLevel.WARN,
  includeTimestamp: false,
});

const PAGE_OPENED_AT = Date.now();

/**
 * Chrome slows a hidden tab's repeating timers to one a minute but not a single timeout; a timeout
 * runs late after the computer sleeps, which the interval catches.
 */
function waitUntil(time: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (signal.aborted || Date.now() >= time) {
        clearInterval(interval);
        clearTimeout(timeout);
        resolve();
      }
    };
    const interval = setInterval(check, 1000);
    const timeout = setTimeout(check, time - Date.now());
    signal.addEventListener('abort', check);
    check();
  });
}

/** Finishes the running block in one tab at a time. Mounted once, in App, so it runs on every page. */
export function usePomodoroLeader() {
  const endsAt = usePomodoroStore(timerEndsAt);

  useEffect(() => {
    if (endsAt === null) {
      return;
    }
    const superseded = new AbortController();

    const finishWhenDue = async () => {
      await waitUntil(endsAt, superseded.signal);
      if (!superseded.signal.aborted) {
        await usePomodoroStore.getState().completeSession({ isRecovery: endsAt < PAGE_OPENED_AT });
      }
    };

    const finishing = navigator.locks
      ? navigator.locks.request('pomodoro-timer-leader', finishWhenDue)
      : finishWhenDue();
    finishing.catch((error: unknown) => logger.error('Could not finish the focus timer', error));

    return () => superseded.abort();
  }, [endsAt]);
}
