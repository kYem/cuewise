import type { Notifier, TimerMode } from '@cuewise/shared';
import type { SavedTimer } from '../pomodoro-session-end';
import { openPomodoroTab, type PomodoroTab } from './pomodoro-tabs.fixtures';
import { savedTimer } from './pomodoro-timer.fixtures';

export const WORK_SECONDS = 25 * 60;
export const BREAK_SECONDS = 5 * 60;
export const LIMIT_SECONDS = 4 * 60 * 60;

/** A stopwatch as the page saves it, started at STARTED_AT. */
export function savedStopwatch(overrides: SavedTimer = {}): SavedTimer {
  return savedTimer({
    currentSessionId: 'session-1',
    timerMode: 'stopwatch',
    sessionMode: 'stopwatch',
    timeRemaining: LIMIT_SECONDS,
    totalTime: LIMIT_SECONDS,
    ...overrides,
  });
}

/** Each tab loads its own copy of the platform registry, so the notifier goes in after it opens. */
export async function openNotifyingTab(notifier: Notifier): Promise<PomodoroTab> {
  const tab = await openPomodoroTab();
  const { configurePlatform } = await import('@cuewise/shared');
  configurePlatform({ notifier });
  return tab;
}

export async function chooseMode(timerMode: TimerMode): Promise<void> {
  await chrome.storage.local.set({ 'settings.timerMode': timerMode });
}
