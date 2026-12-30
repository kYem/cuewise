import { getPomodoroSessions } from '@cuewise/storage';
import { fakeNotifier, installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BREAK_SECONDS,
  chooseMode,
  holdSessionSaves,
  LIMIT_SECONDS,
  openNotifyingTab,
  refuseSessionReads,
  refuseSessionSaves,
  savedStopwatch,
  WORK_SECONDS,
} from './__fixtures__/pomodoro-modes.fixtures';
import { openPomodoroTab } from './__fixtures__/pomodoro-tabs.fixtures';
import {
  failNextTimerSave,
  persistTimer,
  STARTED_AT,
  savedTimer,
} from './__fixtures__/pomodoro-timer.fixtures';
import { countsUp } from './pomodoro-session-end';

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

  describe('a stopwatch', () => {
    const LIMIT_AT = STARTED_AT + LIMIT_SECONDS * 1000;

    beforeEach(async () => {
      await chooseMode('stopwatch');
      await persistTimer(savedStopwatch());
    });

    function afterSeconds(seconds: number) {
      vi.setSystemTime(STARTED_AT + seconds * 1000);
    }

    async function reachLimit() {
      const tab = await openNotifyingTab(notifier);
      afterSeconds(LIMIT_SECONDS + 600);
      await tab.getState().completeSession();
      return tab;
    }

    it('saves the time used, in whole minutes', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600 + 42);
      await tab.getState().finish();

      expect(await getPomodoroSessions()).toEqual([
        {
          id: 'session-1',
          type: 'work',
          interrupted: false,
          duration: 10,
          startedAt: new Date(STARTED_AT).toISOString(),
          completedAt: new Date(STARTED_AT + 642_000).toISOString(),
        },
      ]);
    });

    it('lists the saved session', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      await tab.getState().finish();

      expect(tab.getState().sessions).toMatchObject([{ id: 'session-1', duration: 10 }]);
    });

    it('saves the goal it was for', async () => {
      const tab = await openPomodoroTab();
      tab.getState().setSelectedGoal('goal-1');
      afterSeconds(600);
      await tab.getState().finish();

      expect(await getPomodoroSessions()).toMatchObject([{ goalId: 'goal-1' }]);
    });

    it('clears the selected goal once saved', async () => {
      const tab = await openPomodoroTab();
      tab.getState().setSelectedGoal('goal-1');
      afterSeconds(600);
      await tab.getState().finish();

      expect(tab.getState().selectedGoalId).toBeNull();
    });

    it('starts the count to a long break again once saved', async () => {
      await persistTimer(savedStopwatch({ consecutiveWorkSessions: 3 }));
      const tab = await openPomodoroTab();
      afterSeconds(600);
      await tab.getState().finish();

      expect(tab.getState().consecutiveWorkSessions).toBe(0);
    });

    it('returns to an idle stopwatch at zero', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      await tab.getState().finish();

      expect(tab.getState()).toMatchObject({
        status: 'idle',
        currentSessionId: null,
        timeRemaining: LIMIT_SECONDS,
        totalTime: LIMIT_SECONDS,
      });
    });

    it('celebrates a saved finish', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      await tab.getState().finish();

      expect(celebrate).toHaveBeenCalledTimes(1);
    });

    it('dates a session finished the next day to when it was paused', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      tab.getState().pause();
      afterSeconds(24 * 3600);
      await tab.getState().finish();

      expect(await getPomodoroSessions()).toMatchObject([
        {
          duration: 10,
          startedAt: new Date(STARTED_AT).toISOString(),
          completedAt: new Date(STARTED_AT + 600_000).toISOString(),
        },
      ]);
    });

    it('stops counting before the save, in case the page closes during it', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(3600);
      const { reached, release } = holdSessionSaves();
      const finishing = tab.getState().finish();
      await reached;
      const reopened = await openPomodoroTab();

      expect(reopened.getState()).toMatchObject({
        status: 'paused',
        timeRemaining: LIMIT_SECONDS - 3600,
      });
      release();
      await finishing;
    });

    it('saves the session only once the pause is stored', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      failNextTimerSave((timer) => timer.status === 'paused');
      const finishing = tab.getState().finish();
      await vi.advanceTimersByTimeAsync(500);

      expect(await getPomodoroSessions()).toEqual([]);
      await vi.advanceTimersByTimeAsync(10_000);
      await finishing;
    });

    it('leaves a session running that another tab started during the save', async () => {
      const tab = await openPomodoroTab();
      const other = await openPomodoroTab();
      afterSeconds(600);
      const { reached, release } = holdSessionSaves();
      const finishing = tab.getState().finish();
      await reached;
      other.getState().reset();
      other.getState().start();
      release();
      await finishing;

      await other.persist.rehydrate();
      expect(other.getState()).toMatchObject({
        status: 'running',
        currentSessionId: expect.not.stringMatching('session-1'),
      });
    });

    it('leaves a session running that was started while the pause was still being stored', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      failNextTimerSave((timer) => timer.status === 'paused');
      const finishing = tab.getState().finish();
      await vi.advanceTimersByTimeAsync(0);
      tab.getState().reset();
      tab.getState().start();
      await vi.advanceTimersByTimeAsync(10_000);
      await finishing;

      expect(tab.getState().status).toBe('running');
    });

    it('saves one minute at exactly 60 seconds', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(60);
      await tab.getState().finish();

      expect(await getPomodoroSessions()).toMatchObject([{ duration: 1 }]);
    });

    it('saves nothing under a minute', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(59);
      await tab.getState().finish();

      expect(await getPomodoroSessions()).toHaveLength(0);
    });

    it('says why nothing was saved', async () => {
      const tab = await openPomodoroTab();
      const { useToastStore } = await import('./toast-store');
      afterSeconds(59);
      await tab.getState().finish();

      expect(useToastStore.getState().toasts).toMatchObject([
        { type: 'info', message: 'Under a minute, so nothing was saved.' },
      ]);
    });

    it('saves nothing when another tab already reset it', async () => {
      const tab = await openPomodoroTab();
      const other = await openPomodoroTab();
      afterSeconds(600);
      other.getState().reset();
      await vi.advanceTimersByTimeAsync(0);
      await tab.getState().finish();

      expect(await getPomodoroSessions()).toHaveLength(0);
    });

    it('goes back to idle when finished under a minute', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(59);
      await tab.getState().finish();

      expect(tab.getState().status).toBe('idle');
    });

    it('keeps the time used, paused, when the save fails', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      refuseSessionSaves();
      await tab.getState().finish();

      expect(tab.getState()).toMatchObject({
        status: 'paused',
        currentSessionId: 'session-1',
        timeRemaining: LIMIT_SECONDS - 600,
        error: 'Failed to save session. Please try again.',
      });
    });

    it('keeps the time used, paused, when the saved sessions cannot be read', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(600);
      refuseSessionReads();
      await tab.getState().finish();

      expect(tab.getState()).toMatchObject({
        status: 'paused',
        currentSessionId: 'session-1',
        timeRemaining: LIMIT_SECONDS - 600,
      });
    });

    it('says it is paused when storage is full', async () => {
      const tab = await openPomodoroTab();
      const { useToastStore } = await import('./toast-store');
      afterSeconds(600);
      refuseSessionSaves('quota exceeded');
      await tab.getState().finish();

      expect(useToastStore.getState().toasts).toMatchObject([
        {
          type: 'warning',
          message:
            'Storage is full, so the stopwatch is paused with its time kept. Turn off Chrome sync in settings or free up space, then finish again.',
        },
      ]);
    });

    it('pauses at the limit, remembering when it got there', async () => {
      const tab = await reachLimit();

      expect(tab.getState()).toMatchObject({
        status: 'paused',
        timeRemaining: 0,
        lastTickTime: LIMIT_AT,
      });
    });

    it('saves nothing at the limit', async () => {
      await reachLimit();

      expect(await getPomodoroSessions()).toHaveLength(0);
    });

    it('does not celebrate at the limit', async () => {
      await reachLimit();

      expect(celebrate).not.toHaveBeenCalled();
    });

    it('says so when it stops at the limit', async () => {
      await reachLimit();

      expect(notifier.notify).toHaveBeenCalledWith(
        expect.objectContaining({ body: 'Stopwatch stopped at 4 hours' })
      );
    });

    it('does not resume from the limit', async () => {
      const tab = await reachLimit();
      tab.getState().resume();

      expect(tab.getState().status).toBe('paused');
    });

    it('dates a finish at the limit to when it got there', async () => {
      const tab = await reachLimit();
      await tab.getState().finish();

      expect(await getPomodoroSessions()).toMatchObject([
        {
          duration: 240,
          startedAt: new Date(STARTED_AT).toISOString(),
          completedAt: new Date(LIMIT_AT).toISOString(),
        },
      ]);
    });

    it('dates it the same when paused by hand once past the limit', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(LIMIT_SECONDS + 1);
      tab.getState().pause();

      expect(tab.getState().lastTickTime).toBe(LIMIT_AT);
    });

    it('keeps other tabs from stopping it at the limit until the pause is stored', async () => {
      const tab = await openPomodoroTab();
      afterSeconds(LIMIT_SECONDS);
      failNextTimerSave((timer) => timer.status === 'paused');
      const settled = vi.fn();
      const stopping = tab.getState().completeSession().then(settled);
      await vi.advanceTimersByTimeAsync(500);

      expect(settled).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(10_000);
      await stopping;
    });

    it('resets to the mode chosen while it ran', async () => {
      const tab = await openPomodoroTab();
      await chooseMode('pomodoro');
      await tab.getState().reloadSettings();
      tab.getState().reset();

      expect(tab.getState()).toMatchObject({
        status: 'idle',
        sessionMode: 'pomodoro',
        timeRemaining: WORK_SECONDS,
      });
    });

    it('keeps counting up when the mode changes while it runs', async () => {
      const tab = await openPomodoroTab();
      await chooseMode('pomodoro');
      await tab.getState().reloadSettings();

      expect(countsUp(tab.getState())).toBe(true);
    });

    it('goes back to an idle Pomodoro session when the mode changed while it ran', async () => {
      const tab = await openPomodoroTab();
      await chooseMode('pomodoro');
      await tab.getState().reloadSettings();
      afterSeconds(600);
      await tab.getState().finish();

      expect(tab.getState()).toMatchObject({ status: 'idle', timeRemaining: WORK_SECONDS });
    });
  });

  it('keeps a Pomodoro session counting down when the mode changes to stopwatch', async () => {
    await persistTimer(savedTimer({ currentSessionId: 'session-1', totalTime: WORK_SECONDS }));
    const tab = await openPomodoroTab();
    await chooseMode('stopwatch');
    await tab.getState().reloadSettings();

    expect(countsUp(tab.getState())).toBe(false);
  });

  it('keeps the time of a paused session when the mode changes', async () => {
    await persistTimer(
      savedTimer({
        status: 'paused',
        currentSessionId: 'session-1',
        timeRemaining: 720,
        totalTime: WORK_SECONDS,
      })
    );
    const tab = await openPomodoroTab();
    await chooseMode('stopwatch');
    await tab.getState().reloadSettings();

    expect(tab.getState()).toMatchObject({ sessionMode: 'pomodoro', timeRemaining: 720 });
  });

  it('takes a break after a plain timer when the mode changed to Pomodoro while it ran', async () => {
    await chooseMode('timer');
    await persistTimer(
      savedTimer({
        currentSessionId: 'session-1',
        totalTime: WORK_SECONDS,
        timerMode: 'timer',
        sessionMode: 'timer',
      })
    );
    const tab = await openPomodoroTab();
    await chooseMode('pomodoro');
    await tab.getState().reloadSettings();
    vi.setSystemTime(STARTED_AT + WORK_SECONDS * 1000);
    await tab.getState().completeSession();

    expect(tab.getState()).toMatchObject({ status: 'running', sessionType: 'break' });
  });

  it('opens a new tab on an idle block of the chosen mode', async () => {
    await chooseMode('stopwatch');
    const tab = await openPomodoroTab();
    await tab.getState().initialize();

    expect(tab.getState()).toMatchObject({
      status: 'idle',
      sessionMode: 'stopwatch',
      timeRemaining: LIMIT_SECONDS,
    });
  });

  it('skips the last work session before a long break to that break', async () => {
    await persistTimer(savedTimer({ currentSessionId: 'session-1', consecutiveWorkSessions: 3 }));
    const tab = await openPomodoroTab();
    tab.getState().skip();

    expect(tab.getState()).toMatchObject({ status: 'idle', sessionType: 'longBreak' });
  });

  it('skips a break to an idle work session', async () => {
    await persistTimer(savedTimer({ sessionType: 'break', currentSessionId: 'break-1' }));
    const tab = await openPomodoroTab();
    tab.getState().skip();

    expect(tab.getState()).toMatchObject({
      status: 'idle',
      sessionType: 'work',
      timeRemaining: WORK_SECONDS,
    });
  });

  it('resumes a Pomodoro session paused at zero', async () => {
    await persistTimer(
      savedTimer({ status: 'paused', currentSessionId: 'session-1', timeRemaining: 0 })
    );
    const tab = await openPomodoroTab();
    tab.getState().resume();

    expect(tab.getState().status).toBe('running');
  });

  it('starts in the saved mode before settings have loaded', async () => {
    await persistTimer(savedStopwatch({ status: 'idle', currentSessionId: null }));
    const tab = await openPomodoroTab();
    tab.getState().start();

    expect(tab.getState()).toMatchObject({
      status: 'running',
      sessionMode: 'stopwatch',
      timeRemaining: LIMIT_SECONDS,
    });
  });

  it('finishes a session saved before modes existed as Pomodoro', async () => {
    await persistTimer(savedTimer({ currentSessionId: 'session-1', totalTime: WORK_SECONDS }));
    const tab = await openPomodoroTab();
    vi.setSystemTime(STARTED_AT + WORK_SECONDS * 1000);
    await tab.getState().completeSession();

    expect(tab.getState()).toMatchObject({ status: 'running', sessionType: 'break' });
  });
});
