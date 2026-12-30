import type { Notifier, TimerMode } from '@cuewise/shared';
import type { MockChromeStorageEvent } from '@cuewise/test-utils/mocks';
import { vi } from 'vitest';
import type { SavedTimer } from '../pomodoro-session-end';
import { openPomodoroTab, type PomodoroTab } from './pomodoro-tabs.fixtures';
import { savedTimer } from './pomodoro-timer.fixtures';
import { deferred } from './weather-store.fixtures';

export const WORK_SECONDS = 25 * 60;
export const BREAK_SECONDS = 5 * 60;
export const LIMIT_SECONDS = 4 * 60 * 60;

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

export async function receiveSyncedMode(timerMode: TimerMode): Promise<void> {
  await chooseMode(timerMode);
  (chrome.storage.onChanged as unknown as MockChromeStorageEvent).fire(
    { 'settings.timerMode': {} },
    'local'
  );
  await vi.advanceTimersByTimeAsync(0);
}

function onSessionSaves(answer: (save: () => Promise<void>) => Promise<void>): void {
  const set = vi.mocked(chrome.storage.local.set);
  const save = set.getMockImplementation() as (items: object) => Promise<void>;
  set.mockImplementation((items) =>
    'pomodoroSessions' in items ? answer(() => save(items)) : save(items)
  );
}

export function refuseSessionSaves(reason = 'disk full'): void {
  onSessionSaves(() => Promise.reject(new Error(reason)));
}

export function refuseSessionReads(): void {
  const get = vi.mocked(chrome.storage.local.get);
  const read = get.getMockImplementation() as (keys: unknown) => Promise<object>;
  get.mockImplementation((async (keys: unknown) => {
    if ([keys].flat().includes('pomodoroSessions')) {
      throw new Error('storage unavailable');
    }
    return read(keys);
  }) as typeof chrome.storage.local.get);
}

/** Keeps session saves waiting until `release` is called; `reached` settles once one is waiting. */
export function holdSessionSaves() {
  const gate = deferred<void>();
  const reached = deferred<void>();
  onSessionSaves(async (save) => {
    reached.release();
    await gate.promise;
    await save();
  });
  return { reached: reached.promise, release: gate.release };
}
