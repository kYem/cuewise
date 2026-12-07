import { STORAGE_KEYS } from '@cuewise/shared';
import { chromeLocalStorage } from '../adapters/zustand-chrome-adapter';
import type { PomodoroStore } from './pomodoro-store';

export type SavedTimer = Partial<
  Pick<PomodoroStore, 'status' | 'sessionType' | 'timeRemaining' | 'lastTickTime'>
>;

/** The timer ticks only in an open page, so with every tab closed the saved state stays 'running'. */
export function workSessionEnd(saved: SavedTimer | undefined, now: number): number | null {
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

/** Reads what the store persisted, for a host that never loads the store: the service worker. */
export async function readWorkSessionEnd(now: number): Promise<number | null> {
  const raw = await chromeLocalStorage.getItem(STORAGE_KEYS.POMODORO_STATE);
  if (raw === null) {
    return null;
  }
  return workSessionEnd((JSON.parse(raw) as { state?: SavedTimer }).state, now);
}
