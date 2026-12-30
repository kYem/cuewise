import { vi } from 'vitest';
import type { SavedTimer } from '../pomodoro-session-end';

export const STARTED_AT = Date.parse('2026-12-05T12:00:00.000Z');

/** The timer as the page saves it: a work session started at STARTED_AT with 25 minutes left. */
export function savedTimer(overrides: SavedTimer = {}): SavedTimer {
  return {
    status: 'running',
    sessionType: 'work',
    timeRemaining: 25 * 60,
    lastTickTime: STARTED_AT,
    ...overrides,
  };
}

export async function persistTimer(timer: SavedTimer): Promise<void> {
  await chrome.storage.local.set({ pomodoroState: JSON.stringify({ state: timer, version: 0 }) });
}

export function failNextTimerSave(matches: (timer: SavedTimer) => boolean) {
  const set = vi.mocked(chrome.storage.local.set);
  const save = set.getMockImplementation() as (items: object) => Promise<void>;
  set.mockImplementation(async (items) => {
    if ('pomodoroState' in items && matches(JSON.parse(String(items.pomodoroState)).state)) {
      set.mockImplementation(save);
      throw new Error('disk full');
    }
    return save(items);
  });
}
