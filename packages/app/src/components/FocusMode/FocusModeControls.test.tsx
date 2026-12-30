import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMIT_SECONDS, savedStopwatch } from '../../stores/__fixtures__/pomodoro-modes.fixtures';
import { STARTED_AT } from '../../stores/__fixtures__/pomodoro-timer.fixtures';
import { usePomodoroStore } from '../../stores/pomodoro-store';
import { FocusModeControls } from './FocusModeControls';

describe('FocusModeControls', () => {
  const pomodoro = usePomodoroStore.getState();

  afterEach(() => {
    usePomodoroStore.setState(pomodoro);
    vi.useRealTimers();
  });

  it('offers a skip and no finish in Pomodoro', () => {
    render(<FocusModeControls onExit={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Skip to next session' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finish and save' })).not.toBeInTheDocument();
  });

  it('swaps the skip for a finish on a running stopwatch', () => {
    vi.useFakeTimers({ now: STARTED_AT + 60_000 });
    usePomodoroStore.setState(savedStopwatch());
    render(<FocusModeControls onExit={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Finish and save' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Skip to next session' })).not.toBeInTheDocument();
  });

  it('finishes a stopwatch', async () => {
    const finish = vi.fn();
    usePomodoroStore.setState({ ...savedStopwatch(), finish });
    render(<FocusModeControls onExit={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Finish and save' }));

    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('offers no skip while a stopwatch runs on after the mode went back to Pomodoro', () => {
    usePomodoroStore.setState(savedStopwatch({ timerMode: 'pomodoro' }));
    render(<FocusModeControls onExit={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Skip to next session' })).not.toBeInTheDocument();
  });

  it('offers no skip on a plain timer', () => {
    usePomodoroStore.setState({ timerMode: 'timer' });
    render(<FocusModeControls onExit={vi.fn()} />);

    expect(screen.queryByRole('button', { name: 'Skip to next session' })).not.toBeInTheDocument();
  });

  it('cannot resume a stopwatch stopped at its limit', () => {
    usePomodoroStore.setState(
      savedStopwatch({ status: 'paused', timeRemaining: 0, totalTime: LIMIT_SECONDS })
    );
    render(<FocusModeControls onExit={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Start timer' })).toBeDisabled();
  });
});
