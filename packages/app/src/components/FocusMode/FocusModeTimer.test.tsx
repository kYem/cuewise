import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTED_AT, savedTimer } from '../../stores/__fixtures__/pomodoro-timer.fixtures';
import { usePomodoroStore } from '../../stores/pomodoro-store';
import { FocusModeTimer } from './FocusModeTimer';

describe('FocusModeTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: STARTED_AT });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts the running timer down', () => {
    usePomodoroStore.setState(savedTimer());
    render(<FocusModeTimer />);

    act(() => {
      vi.advanceTimersByTime(2_000);
    });

    expect(screen.getByRole('timer')).toHaveTextContent('24:58');
  });
});
