import { getPomodoroSessions } from '@cuewise/storage';
import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPomodoroTab, type PomodoroTab } from './__fixtures__/pomodoro-tabs.fixtures';
import { persistTimer, STARTED_AT, savedTimer } from './__fixtures__/pomodoro-timer.fixtures';

const SESSION_MS = 25 * 60 * 1000;

describe('a tab that has not heard about a change in another tab', () => {
  let outdated: PomodoroTab;
  let other: PomodoroTab;
  let removeLockManager: () => void;

  beforeEach(async () => {
    vi.useFakeTimers({ now: STARTED_AT });
    removeLockManager = installLockManagerMock();
    await persistTimer(savedTimer({ currentSessionId: 'session-1', totalTime: 25 * 60 }));
    outdated = await openPomodoroTab();
    other = await openPomodoroTab();
    vi.setSystemTime(STARTED_AT + 1_000);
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
      vi.setSystemTime(STARTED_AT + SESSION_MS);
    });

    it('leaves the timer paused', async () => {
      other.getState().pause();
      await outdated.getState().completeSession();

      expect((await readSavedState()).status).toBe('paused');
    });

    it('leaves the timer reset', async () => {
      other.getState().reset();
      await outdated.getState().completeSession();

      expect((await readSavedState()).status).toBe('idle');
      expect(await getPomodoroSessions()).toHaveLength(0);
    });

    it('leaves the break stopped when the pause lands during the save', async () => {
      const set = vi.mocked(chrome.storage.local.set);
      const save = set.getMockImplementation() as (items: object) => Promise<void>;
      set.mockImplementation(async (items) => {
        if ('pomodoroSessions' in items) {
          other.getState().pause();
        }
        return save(items);
      });
      await outdated.getState().completeSession();
      set.mockImplementation(save);

      expect(await readSavedState()).toMatchObject({ status: 'idle', sessionType: 'break' });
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
      const { currentSessionId } = other.getState();
      await outdated.getState().completeSession();

      expect((await readSavedState()).currentSessionId).toBe(currentSessionId);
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

  it('keeps a started session through a reload when its first save failed', async () => {
    other.getState().reset();
    await vi.advanceTimersByTimeAsync(0);
    vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('disk full'));
    other.getState().start();
    await vi.advanceTimersByTimeAsync(1_000);

    expect((await readSavedState()).status).toBe('running');
  });

  it('stores the break when its first save failed', async () => {
    vi.setSystemTime(STARTED_AT + SESSION_MS);
    const set = vi.mocked(chrome.storage.local.set);
    const save = set.getMockImplementation() as (items: object) => Promise<void>;
    let refusals = 0;
    set.mockImplementation(async (items) => {
      const stored = JSON.stringify(items);
      if ('pomodoroState' in items && stored.includes('break\\"') && refusals === 0) {
        refusals += 1;
        throw new Error('disk full');
      }
      return save(items);
    });
    const finishing = other.getState().completeSession();
    await vi.advanceTimersByTimeAsync(1_000);
    await finishing;
    set.mockImplementation(save);

    expect(refusals).toBe(1);
    expect((await readSavedState()).sessionType).toBe('break');
  });

  it('saves the timer without the session history', async () => {
    vi.setSystemTime(STARTED_AT + SESSION_MS);
    await other.getState().completeSession();

    const { pomodoroState } = await chrome.storage.local.get('pomodoroState');
    expect(JSON.parse(pomodoroState as string).state).not.toHaveProperty('sessions');
  });

  it('takes no time off for a pause', async () => {
    other.getState().pause();
    vi.setSystemTime(STARTED_AT + 600_000);
    other.getState().resume();
    vi.setSystemTime(STARTED_AT + 610_000);
    other.getState().pause();

    expect((await readSavedState()).timeRemaining).toBe(25 * 60 - 11);
  });

  it('pauses with the time that is really left', async () => {
    vi.setSystemTime(STARTED_AT + 90_000);
    other.getState().pause();

    expect((await readSavedState()).timeRemaining).toBe(25 * 60 - 90);
  });
});
