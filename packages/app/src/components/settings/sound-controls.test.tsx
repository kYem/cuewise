import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installFakeAudio } from '../../utils/__fixtures__/sounds.fixtures';
import { INBOX_SOUND_OPTIONS, PlayButton, SOUND_OPTIONS } from './sound-controls';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sound options', () => {
  it('offers Arrival for new mail', () => {
    expect(INBOX_SOUND_OPTIONS).toContainEqual({ value: 'arrival', label: 'Arrival' });
  });

  it('keeps Arrival out of the Pomodoro sounds', () => {
    expect(SOUND_OPTIONS.map((option) => option.value)).not.toContain('arrival');
  });
});

describe('PlayButton', () => {
  it('previews the arrival sound for the inbox', async () => {
    const started = installFakeAudio();
    render(<PlayButton sound="arrival" context="inbox" />);

    await userEvent.click(screen.getByRole('button', { name: 'Preview sound' }));

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('arrival');
  });
});
