import { getPomodoroSessions } from '@cuewise/storage';
import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPomodoroTab, type PomodoroTab } from './__fixtures__/pomodoro-tabs.fixtures';
import { persistTimer, STARTED_AT, savedTimer } from './__fixtures__/pomodoro-timer.fixtures';
import type { SavedTimer } from './pomodoro-session-end';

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

  function failNextTimerSave(matches: (timer: SavedTimer) => boolean) {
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

  it('keeps a reset made in another tab while a failed pause waits to be saved again', async () => {
    vi.mocked(chrome.storage.local.set).mockRejectedValueOnce(new Error('disk full'));
    outdated.getState().pause();
    await vi.advanceTimersByTimeAsync(500);
    other.getState().reset();
    await vi.advanceTimersByTimeAsync(6_000);

    expect((await readSavedState()).status).toBe('idle');
  });

  describe('when the first save of the break fails', () => {
    let finishing: Promise<void>;
    const finished = vi.fn();

    beforeEach(async () => {
      vi.setSystemTime(STARTED_AT + SESSION_MS);
      finished.mockClear();
      failNextTimerSave((timer) => timer.sessionType === 'break');
      finishing = other.getState().completeSession().then(finished);
      await vi.advanceTimersByTimeAsync(500);
    });

    it('stores the break on the retry', async () => {
      await vi.advanceTimersByTimeAsync(500);
      await finishing;

      expect((await readSavedState()).sessionType).toBe('break');
    });

    it('keeps other tabs from finishing the session until the break is stored', async () => {
      expect(other.getState().sessionType).toBe('break');
      expect(finished).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(500);

      expect(finished).toHaveBeenCalledTimes(1);
    });
  });

  it('leaves the timer reset when another tab resets it during a save that throws', async () => {
    vi.setSystemTime(STARTED_AT + SESSION_MS);
    const get = vi.mocked(chrome.storage.local.get);
    const read = get.getMockImplementation() as (keys: unknown) => Promise<object>;
    get.mockImplementation(async (keys: unknown) => {
      if (JSON.stringify(keys)?.includes('pomodoroSessions')) {
        get.mockImplementation(read as typeof chrome.storage.local.get);
        other.getState().reset();
        throw new Error('storage unavailable');
      }
      return read(keys);
    });
    await outdated.getState().completeSession();

    expect((await readSavedState()).status).toBe('idle');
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
