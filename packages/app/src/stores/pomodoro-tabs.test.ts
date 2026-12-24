import { installLockManagerMock } from '@cuewise/test-utils/mocks';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openPomodoroTab, type PomodoroTab } from './__fixtures__/pomodoro-tabs.fixtures';
import { persistTimer, savedTimer, TICKED_AT } from './__fixtures__/pomodoro-timer.fixtures';

describe('a tab that ticks before it hears about a change in another tab', () => {
  let ticking: PomodoroTab;
  let other: PomodoroTab;
  let removeLockManager: () => void;

  beforeEach(async () => {
    vi.useFakeTimers({ now: TICKED_AT });
    removeLockManager = installLockManagerMock();
    await persistTimer(savedTimer());
    ticking = await openPomodoroTab();
    other = await openPomodoroTab();
    vi.setSystemTime(TICKED_AT + 1_000);
  });

  afterEach(() => {
    removeLockManager();
    vi.useRealTimers();
  });

  async function readTimerAfterTick() {
    ticking.getState().tick();
    await vi.advanceTimersByTimeAsync(0);
    await ticking.persist.rehydrate();
    return ticking.getState();
  }

  it('leaves the timer paused', async () => {
    other.getState().pause();

    expect((await readTimerAfterTick()).status).toBe('paused');
  });

  it('leaves the timer reset', async () => {
    other.getState().reset();

    expect((await readTimerAfterTick()).status).toBe('idle');
  });

  it('leaves a skipped session on its break', async () => {
    other.getState().skip();

    expect((await readTimerAfterTick()).sessionType).toBe('break');
  });

  it('keeps the newly selected goal', async () => {
    other.getState().setSelectedGoal('goal-1');

    expect((await readTimerAfterTick()).selectedGoalId).toBe('goal-1');
  });

  it('still saves the tick when nothing else changed', async () => {
    const { timeRemaining } = await readTimerAfterTick();

    expect(timeRemaining).toBe(25 * 60 - 1);
  });
});
