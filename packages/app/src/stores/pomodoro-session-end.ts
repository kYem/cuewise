import { STORAGE_KEYS } from '@cuewise/shared';
import { chromeLocalStorage } from '../adapters/zustand-chrome-adapter';
import type { PomodoroStore } from './pomodoro-store';

type Countdown = Pick<PomodoroStore, 'status' | 'timeRemaining' | 'lastTickTime'>;

export type SavedTimer = Partial<
  Countdown &
    Pick<
      PomodoroStore,
      | 'sessionType'
      | 'currentSessionId'
      | 'totalTime'
      | 'timerMode'
      | 'sessionMode'
      | 'consecutiveWorkSessions'
    >
>;

export const STOPWATCH_LIMIT_SECONDS = 4 * 60 * 60;

/** A stopwatch is saved as a countdown to its limit; its clock shows the time used, not left. */
export function countsUp(
  timer: Pick<PomodoroStore, 'status' | 'timerMode' | 'sessionMode'>
): boolean {
  return (timer.status === 'idle' ? timer.timerMode : timer.sessionMode) === 'stopwatch';
}

export function inPomodoro(
  timer: Pick<PomodoroStore, 'status' | 'timerMode' | 'sessionMode'>
): boolean {
  return timer.timerMode === 'pomodoro' && !countsUp(timer);
}

export function stoppedAtLimit(
  timer: Pick<PomodoroStore, 'status' | 'timeRemaining' | 'sessionMode'>
): boolean {
  return (
    timer.sessionMode === 'stopwatch' && timer.status === 'paused' && timer.timeRemaining === 0
  );
}

/** When the running block ends, or null when nothing is counting down. */
export function timerEndsAt(timer: Partial<Countdown>): number | null {
  if (
    timer.status !== 'running' ||
    typeof timer.timeRemaining !== 'number' ||
    typeof timer.lastTickTime !== 'number'
  ) {
    return null;
  }
  return timer.lastTickTime + timer.timeRemaining * 1000;
}

export function secondsLeft(timer: Countdown, now: number): number {
  const endsAt = timerEndsAt(timer);
  if (endsAt === null) {
    return timer.timeRemaining;
  }
  return Math.min(timer.timeRemaining, Math.max(0, Math.ceil((endsAt - now) / 1000)));
}

/** A saved 'running' state outlives its page, so an end already past means no session. */
export function workSessionEnd(saved: SavedTimer | undefined, now: number): number | null {
  if (saved?.sessionType !== 'work') {
    return null;
  }
  const endsAt = timerEndsAt(saved);
  return endsAt !== null && endsAt > now ? endsAt : null;
}

/** Reads the persisted timer, so a host without the live store (the extension's service worker) still sees it. */
export async function readWorkSessionEnd(now: number): Promise<number | null> {
  const raw = await chromeLocalStorage.getItem(STORAGE_KEYS.POMODORO_STATE);
  if (raw === null) {
    return null;
  }
  return workSessionEnd((JSON.parse(raw) as { state?: SavedTimer }).state, now);
}
