import { getPomodoroSessions } from '@cuewise/storage';
import { fakeNotifier, installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BREAK_SECONDS,
  chooseMode,
  openNotifyingTab,
  WORK_SECONDS,
} from './__fixtures__/pomodoro-modes.fixtures';
import { openPomodoroTab } from './__fixtures__/pomodoro-tabs.fixtures';
import { persistTimer, STARTED_AT, savedTimer } from './__fixtures__/pomodoro-timer.fixtures';

const { celebrate } = vi.hoisted(() => ({ celebrate: vi.fn() }));

vi.mock('./celebration-store', () => ({
  useCelebrationStore: { getState: () => ({ celebrate }) },
}));

const notifier = fakeNotifier();

describe('focus timer modes', () => {
  let removeLockManager: () => void;

  beforeEach(() => {
    vi.useFakeTimers({ now: STARTED_AT });
    removeLockManager = installLockManagerMock();
    celebrate.mockClear();
    notifier.notify.mockClear();
  });

  afterEach(() => {
    removeLockManager();
    vi.useRealTimers();
  });

  describe('a plain timer whose time is up', () => {
    async function finishPlainTimer() {
      await chooseMode('timer');
      await persistTimer(
        savedTimer({
          currentSessionId: 'session-1',
          totalTime: WORK_SECONDS,
          timerMode: 'timer',
          consecutiveWorkSessions: 2,
        })
      );
      const tab = await openNotifyingTab(notifier);
      vi.setSystemTime(STARTED_AT + WORK_SECONDS * 1000);
      await tab.getState().completeSession();
      return tab.getState();
    }

    it('stops at a full, idle work session with no break', async () => {
      expect(await finishPlainTimer()).toMatchObject({
        status: 'idle',
        sessionType: 'work',
        timeRemaining: WORK_SECONDS,
        currentSessionId: null,
        consecutiveWorkSessions: 0,
      });
    });

    it('saves the session', async () => {
      await finishPlainTimer();

      expect(await getPomodoroSessions()).toMatchObject([{ id: 'session-1', duration: 25 }]);
    });

    it('celebrates', async () => {
      await finishPlainTimer();

      expect(celebrate).toHaveBeenCalledTimes(1);
    });

    it('does not mention a break', async () => {
      await finishPlainTimer();

      expect(notifier.notify).toHaveBeenCalledWith(
        expect.objectContaining({ body: 'Work session complete!' })
      );
    });
  });

  describe('a break when the mode changes to plain timer', () => {
    it('runs to its end and then leaves an idle work session', async () => {
      await persistTimer(
        savedTimer({
          sessionType: 'break',
          currentSessionId: 'break-1',
          timeRemaining: BREAK_SECONDS,
          totalTime: BREAK_SECONDS,
        })
      );
      const tab = await openPomodoroTab();
      await chooseMode('timer');
      await tab.getState().reloadSettings();
      expect(tab.getState()).toMatchObject({ status: 'running', sessionType: 'break' });

      vi.setSystemTime(STARTED_AT + BREAK_SECONDS * 1000);
      await tab.getState().completeSession();

      expect(tab.getState()).toMatchObject({
        status: 'idle',
        sessionType: 'work',
        timeRemaining: WORK_SECONDS,
      });
    });

    it('becomes an idle work session when it has not started', async () => {
      await persistTimer(
        savedTimer({ status: 'idle', sessionType: 'break', timeRemaining: BREAK_SECONDS })
      );
      const tab = await openPomodoroTab();
      await chooseMode('timer');
      await tab.getState().reloadSettings();

      expect(tab.getState()).toMatchObject({ sessionType: 'work', timeRemaining: WORK_SECONDS });
    });
  });
});
