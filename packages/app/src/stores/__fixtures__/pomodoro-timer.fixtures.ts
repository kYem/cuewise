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
