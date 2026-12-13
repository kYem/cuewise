import { defaultSettings } from '@cuewise/test-utils/fixtures';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeAudio } from '../../utils/__fixtures__/sounds.fixtures';
import type { SettingsSectionProps } from './settings-types';
import { INBOX_SOUND_OPTIONS, PlayButton, SOUND_OPTIONS } from './sound-controls';

const sectionProps: SettingsSectionProps = {
  s: { ...defaultSettings, inboxSound: 'arrival', pomodoroCompletionSound: 'bell' },
  set: vi.fn(),
  filter: '',
  onReset: vi.fn(),
  onOpenSoundsPanel: vi.fn(),
  onOpenSection: vi.fn(),
  accountSections: [],
};

describe('sound options', () => {
  it('offers Arrival for new mail', () => {
    expect(INBOX_SOUND_OPTIONS).toContainEqual({ value: 'arrival', label: 'Arrival' });
  });

  it('keeps Arrival out of the Pomodoro sounds', () => {
    expect(SOUND_OPTIONS.map((option) => option.value)).not.toContain('arrival');
  });
});

describe('PlayButton', () => {
  it('plays when clicked', async () => {
    const onPlay = vi.fn();
    render(<PlayButton sound="bell" onPlay={onPlay} />);

    await userEvent.click(screen.getByRole('button', { name: 'Preview sound' }));

    expect(onPlay).toHaveBeenCalledOnce();
  });

  it('is disabled when no sound is chosen', () => {
    render(<PlayButton sound="none" onPlay={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Preview sound' })).toBeDisabled();
  });
});

describe('sound previews in settings', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('previews the arrival sound for the inbox', async () => {
    const started = installFakeAudio();
    const { createInboxSettingsSection } = await import('./InboxSettingsSection');
    const Section = createInboxSettingsSection({}).component;
    render(<Section {...sectionProps} />);

    await userEvent.click(screen.getByRole('button', { name: 'Preview sound' }));

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('arrival');
  });

  it('previews the completion sound of a Pomodoro option', async () => {
    const started = installFakeAudio();
    const { SETTINGS_SECTIONS } = await import('./SettingsSections');
    const Section = SETTINGS_SECTIONS.filter((section) => section.id === 'sound')[0].component;
    render(<Section {...sectionProps} />);

    const [, completion] = screen.getAllByRole('button', { name: 'Preview sound' });
    await userEvent.click(completion);

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('bell-completion');
  });
});
