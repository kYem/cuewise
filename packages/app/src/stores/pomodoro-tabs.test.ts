import { getPomodoroSessions } from '@cuewise/storage';
import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPomodoroTab, type PomodoroTab } from './__fixtures__/pomodoro-tabs.fixtures';
import { persistTimer, savedTimer, TICKED_AT } from './__fixtures__/pomodoro-timer.fixtures';

const SESSION_MS = 25 * 60 * 1000;

describe('a tab that has not heard about a change in another tab', () => {
  let outdated: PomodoroTab;
  let other: PomodoroTab;
  let removeLockManager: () => void;

  beforeEach(async () => {
    vi.useFakeTimers({ now: TICKED_AT });
    removeLockManager = installLockManagerMock();
    await persistTimer(savedTimer({ currentSessionId: 'session-1', totalTime: 25 * 60 }));
    outdated = await openPomodoroTab();
    other = await openPomodoroTab();
    vi.setSystemTime(TICKED_AT + 1_000);
  });

  afterEach(() => {
    removeLockManager();
    vi.useRealTimers();
  });

  async function readSavedState() {
    await vi.advanceTimersByTimeAsync(0);
    return (await openPomodoroTab()).getState();
  }

  describe('when it loads its settings', () => {
    it('leaves the timer paused', async () => {
      other.getState().pause();
      await outdated.getState().initialize();

      expect((await readSavedState()).status).toBe('paused');
    });

    it('leaves the timer reset', async () => {
      other.getState().reset();
      await outdated.getState().initialize();

      expect((await readSavedState()).status).toBe('idle');
    });

    it('leaves a skipped session on its break', async () => {
      other.getState().skip();
      await outdated.getState().initialize();

      expect((await readSavedState()).sessionType).toBe('break');
    });

    it('keeps the newly selected goal', async () => {
      other.getState().setSelectedGoal('goal-1');
      await outdated.getState().initialize();

      expect((await readSavedState()).selectedGoalId).toBe('goal-1');
    });
  });

  describe('when the time is up', () => {
    beforeEach(() => {
      vi.setSystemTime(TICKED_AT + SESSION_MS);
    });

    it('leaves the timer paused', async () => {
      other.getState().pause();
      await outdated.getState().completeSession();

      expect((await readSavedState()).status).toBe('paused');
    });

    it('leaves the timer reset', async () => {
      other.getState().reset();
      await outdated.getState().completeSession();

      expect((await readSavedState()).sessionType).toBe('work');
    });

    it('leaves the timer paused when it hears about the pause mid-check', async () => {
      other.getState().pause();
      const finishing = outdated.getState().completeSession();
      await outdated.persist.rehydrate();
      await finishing;

      expect((await readSavedState()).status).toBe('paused');
    });

    it('does not finish the session a second time', async () => {
      await other.getState().completeSession();
      await outdated.getState().completeSession();

      expect(await getPomodoroSessions()).toHaveLength(1);
      expect((await readSavedState()).sessionType).toBe('break');
    });
  });

  it('finishes a session whose start could not be saved', async () => {
    other.getState().reset();
    await vi.advanceTimersByTimeAsync(0);
    vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('disk full'));
    other.getState().start();
    await vi.advanceTimersByTimeAsync(SESSION_MS);
    await other.getState().completeSession();

    expect(await getPomodoroSessions()).toHaveLength(1);
  });

  it('pauses with the time that is really left', async () => {
    vi.setSystemTime(TICKED_AT + 90_000);
    other.getState().pause();

    expect((await readSavedState()).timeRemaining).toBe(25 * 60 - 90);
  });
});
