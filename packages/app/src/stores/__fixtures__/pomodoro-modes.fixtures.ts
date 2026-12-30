import type { Notifier, TimerMode } from '@cuewise/shared';
import { openPomodoroTab, type PomodoroTab } from './pomodoro-tabs.fixtures';

export const WORK_SECONDS = 25 * 60;
export const BREAK_SECONDS = 5 * 60;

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
