// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { savedTimer, TICKED_AT } from '../stores/__fixtures__/pomodoro-timer.fixtures';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { useSecondsLeft } from './useSecondsLeft';

describe('useSecondsLeft', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: TICKED_AT });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts a running timer down', () => {
    usePomodoroStore.setState(savedTimer({ timeRemaining: 100 }));
    const { result } = renderHook(() => useSecondsLeft());

    act(() => {
      vi.advanceTimersByTime(3_000);
    });

    expect(result.current).toBe(97);
  });

  it('turns over with the timer, not with the moment the page opened', () => {
    usePomodoroStore.setState(savedTimer({ timeRemaining: 100 }));
    vi.setSystemTime(TICKED_AT + 700);
    const { result } = renderHook(() => useSecondsLeft());

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(result.current).toBe(99);
  });

  it('counts on the window it is shown in', () => {
    usePomodoroStore.setState(savedTimer({ timeRemaining: 100 }));
    const shownIn = { setTimeout: vi.fn(() => 1), clearTimeout: vi.fn() } as never;
    const { setTimeout } = shownIn as { setTimeout: Mock };

    renderHook(() => useSecondsLeft(shownIn));

    expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 1000);
  });

  it('holds a paused timer still', () => {
    usePomodoroStore.setState(savedTimer({ status: 'paused', timeRemaining: 100 }));
    const { result } = renderHook(() => useSecondsLeft());

    act(() => {
      vi.advanceTimersByTime(3_000);
    });

    expect(result.current).toBe(100);
  });

  it('stops at zero', () => {
    usePomodoroStore.setState(savedTimer({ timeRemaining: 2 }));
    const { result } = renderHook(() => useSecondsLeft());

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    expect(result.current).toBe(0);
  });
});
