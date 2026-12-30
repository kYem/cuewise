// @vitest-environment jsdom
import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubMatchMedia } from '../components/__fixtures__/media-query.fixtures';
import {
  holdSessionSaves,
  LIMIT_SECONDS,
  receiveSyncedMode,
  savedStopwatch,
  WORK_SECONDS,
} from './__fixtures__/pomodoro-modes.fixtures';
import { openPomodoroTab } from './__fixtures__/pomodoro-tabs.fixtures';
import { persistTimer, STARTED_AT, savedTimer } from './__fixtures__/pomodoro-timer.fixtures';
import type { SavedTimer } from './pomodoro-session-end';

describe('a timer mode that arrives by sync', () => {
  let removeLockManager: () => void;

  beforeEach(() => {
    vi.useFakeTimers({ now: STARTED_AT });
    removeLockManager = installLockManagerMock();
    stubMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    removeLockManager();
    vi.useRealTimers();
  });

  async function loadPage(timer: SavedTimer) {
    await persistTimer(timer);
    const page = await openPomodoroTab();
    const { usePomodoroStorageSync } = await import('./pomodoro-store');
    const { useSettingsStore } = await import('./settings-store');
    await useSettingsStore.getState().initialize();
    await page.getState().initialize();
    await vi.advanceTimersByTimeAsync(0);
    return { page, usePomodoroStorageSync };
  }

  async function openPage(timer: SavedTimer) {
    const { page, usePomodoroStorageSync } = await loadPage(timer);
    renderHook(() => usePomodoroStorageSync());
    return page;
  }

  it('sets an idle timer to that mode', async () => {
    const page = await openPage(savedTimer({ status: 'idle' }));
    await act(() => receiveSyncedMode('stopwatch'));

    expect(page.getState()).toMatchObject({
      timerMode: 'stopwatch',
      timeRemaining: LIMIT_SECONDS,
    });
  });

  it('keeps the time of a running session', async () => {
    const page = await openPage(
      savedTimer({ currentSessionId: 'session-1', totalTime: WORK_SECONDS })
    );
    await act(() => receiveSyncedMode('stopwatch'));

    expect(page.getState()).toMatchObject({
      timerMode: 'stopwatch',
      status: 'running',
      timeRemaining: WORK_SECONDS,
    });
  });

  it('keeps the time of a paused session', async () => {
    const page = await openPage(
      savedTimer({ status: 'paused', currentSessionId: 'session-1', timeRemaining: 720 })
    );
    await act(() => receiveSyncedMode('stopwatch'));

    expect(page.getState()).toMatchObject({ sessionMode: 'pomodoro', timeRemaining: 720 });
  });

  it('applies to the block after a session that is still being saved', async () => {
    const page = await openPage(
      savedTimer({ currentSessionId: 'session-1', timeRemaining: 5, totalTime: WORK_SECONDS })
    );
    const saves = holdSessionSaves();
    vi.setSystemTime(STARTED_AT + 5_000);
    const completing = page.getState().completeSession();
    await saves.reached;
    await act(() => receiveSyncedMode('stopwatch'));
    saves.release();
    await completing;

    expect(page.getState()).toMatchObject({ timerMode: 'stopwatch', status: 'idle' });
  });

  it('does not undo a pause made in another tab', async () => {
    await openPage(savedTimer({ currentSessionId: 'session-1', totalTime: WORK_SECONDS }));
    const other = await openPomodoroTab();
    other.getState().pause();
    await act(() => receiveSyncedMode('stopwatch'));

    await other.persist.rehydrate();
    expect(other.getState().status).toBe('paused');
  });

  it('keeps the saved mode while settings are still loading', async () => {
    await persistTimer(savedStopwatch({ status: 'idle', currentSessionId: null }));
    const page = await openPomodoroTab();
    const { usePomodoroStorageSync } = await import('./pomodoro-store');
    page.setState({ isLoading: false });
    renderHook(() => usePomodoroStorageSync());

    expect(page.getState()).toMatchObject({
      timerMode: 'stopwatch',
      timeRemaining: LIMIT_SECONDS,
    });
  });

  it('writes nothing for a page that already has the mode', async () => {
    const { usePomodoroStorageSync } = await loadPage(savedTimer({ status: 'idle' }));
    const save = vi.mocked(chrome.storage.local.set);
    save.mockClear();
    renderHook(() => usePomodoroStorageSync());
    await vi.advanceTimersByTimeAsync(0);

    expect(save).not.toHaveBeenCalled();
  });
});
