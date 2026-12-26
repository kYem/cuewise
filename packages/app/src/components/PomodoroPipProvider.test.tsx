import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { savedTimer } from '../stores/__fixtures__/pomodoro-timer.fixtures';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { PomodoroPipProvider, usePomodoroPip } from './PomodoroPipProvider';

function PopOutButton() {
  const { open } = usePomodoroPip();
  return (
    <button type="button" onClick={open}>
      Pop out
    </button>
  );
}

describe('PomodoroPipProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    usePomodoroStore.getState().reset();
  });

  it("counts down on the pop-out window's own timers", async () => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    const popOut = frame.contentWindow as Window;
    const schedule = vi.spyOn(popOut, 'setTimeout');
    vi.stubGlobal('documentPictureInPicture', { requestWindow: async () => popOut });
    usePomodoroStore.setState(savedTimer({ lastTickTime: Date.now() }));
    render(
      <PomodoroPipProvider>
        <PopOutButton />
      </PomodoroPipProvider>
    );

    await userEvent.click(screen.getByRole('button', { name: 'Pop out' }));

    await waitFor(() => expect(schedule).toHaveBeenCalled());
    popOut.dispatchEvent(new Event('pagehide'));
    frame.remove();
  });
});
