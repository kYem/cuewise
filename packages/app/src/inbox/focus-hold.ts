import { logger, STORAGE_KEYS } from '@cuewise/shared';
import { getSettings } from '@cuewise/storage';
import { chromeLocalStorage } from '../adapters/zustand-chrome-adapter';

interface SavedTimer {
  status?: string;
  sessionType?: string;
  timeRemaining?: number;
  lastTickTime?: number | null;
}

/**
 * When the running work session ends, or null outside one. The timer ticks only in an open page,
 * so with every tab closed the saved status stays 'running': the end is derived from the last tick.
 */
export function workSessionEnd(saved: SavedTimer | null, now: number): number | null {
  if (
    saved?.status !== 'running' ||
    saved.sessionType !== 'work' ||
    typeof saved.timeRemaining !== 'number' ||
    typeof saved.lastTickTime !== 'number'
  ) {
    return null;
  }
  const endsAt = saved.lastTickTime + saved.timeRemaining * 1000;
  return endsAt > now ? endsAt : null;
}

/** When new-mail alerts may resume, or null when they need not wait. */
export async function inboxHoldUntil(now: number): Promise<number | null> {
  try {
    if (!(await getSettings()).inboxHoldDuringFocus) {
      return null;
    }
    const raw = await chromeLocalStorage.getItem(STORAGE_KEYS.POMODORO_STATE);
    if (raw === null) {
      return null;
    }
    const parsed = JSON.parse(raw) as { state?: SavedTimer };
    return workSessionEnd(parsed.state ?? null, now);
  } catch (error) {
    logger.warn('Could not read the Pomodoro timer; inbox alerts are not held', { error });
    return null;
  }
}
