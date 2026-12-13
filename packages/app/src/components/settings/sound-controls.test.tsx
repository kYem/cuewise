import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeAudio } from '../../utils/__fixtures__/sounds.fixtures';

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sound options', () => {
  it('offers Arrival for new mail', async () => {
    const { INBOX_SOUND_OPTIONS } = await import('./sound-controls');

    expect(INBOX_SOUND_OPTIONS).toContainEqual({ value: 'arrival', label: 'Arrival' });
  });

  it('keeps Arrival out of the Pomodoro sounds', async () => {
    const { SOUND_OPTIONS } = await import('./sound-controls');

    expect(SOUND_OPTIONS.map((option) => option.value)).not.toContain('arrival');
  });
});

describe('PlayButton', () => {
  it('previews the arrival sound for the inbox', async () => {
    const started = installFakeAudio();
    const { PlayButton } = await import('./sound-controls');
    render(<PlayButton sound="arrival" context="inbox" />);

    await userEvent.click(screen.getByRole('button', { name: 'Preview sound' }));

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('arrival');
  });

  it('previews the completion sound of a Pomodoro option', async () => {
    const started = installFakeAudio();
    const { PlayButton } = await import('./sound-controls');
    render(<PlayButton sound="bell" context="completion" />);

    await userEvent.click(screen.getByRole('button', { name: 'Preview sound' }));

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('bell-completion');
  });
});
