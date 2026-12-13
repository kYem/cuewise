import { NOTIFICATION_SOUNDS, type NotificationSoundType } from '@cuewise/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeAudio } from './__fixtures__/sounds.fixtures';

const soundTypes = (Object.keys(NOTIFICATION_SOUNDS) as NotificationSoundType[]).filter(
  (soundType) => soundType !== 'none'
);
const everySound = soundTypes.flatMap((soundType) =>
  (['start', 'completion'] as const).map((kind) => ({ soundType, kind }))
);

describe('notification sounds', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(everySound)('plays the recorded $soundType $kind sound', async ({ soundType, kind }) => {
    const started = installFakeAudio();
    const { previewSound } = await import('./sounds');

    previewSound(soundType, kind);

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain(`${soundType}-${kind}`);
  });

  it('plays the longer arrival sound for new mail', async () => {
    const started = installFakeAudio();
    const { playInboxSound } = await import('./sounds');

    playInboxSound('arrival');

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('arrival');
  });

  it('plays the start sound of a shared option for new mail', async () => {
    const started = installFakeAudio();
    const { playInboxSound } = await import('./sounds');

    playInboxSound('bell');

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('bell-start');
  });

  it('plays nothing for the none sound', async () => {
    const started = installFakeAudio();
    const { playCompletionSound, playStartSound } = await import('./sounds');

    playStartSound('none');
    playCompletionSound('gentle');

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('gentle-completion');
  });

  it('plays the completion sound before a start sound requested in the same tick', async () => {
    const started = installFakeAudio();
    const { playCompletionSound, playStartSound } = await import('./sounds');

    playStartSound('gentle');
    playCompletionSound('gentle');

    await vi.waitFor(() => expect(started).toHaveLength(2));
    expect(started[0].url).toContain('gentle-completion');
    expect(started[1].url).toContain('gentle-start');
    expect(started[1].at).toBeGreaterThan(started[0].at + 0.5);
  });

  it('still plays the other sounds when one fails to load', async () => {
    const started = installFakeAudio('gentle-completion');
    const { playCompletionSound, playStartSound } = await import('./sounds');

    playCompletionSound('gentle');
    playStartSound('gentle');

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('gentle-start');
  });

  it('logs a sound that fails to load with its URL', async () => {
    installFakeAudio('gentle-completion');
    const { logger } = await import('@cuewise/shared');
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const { playCompletionSound } = await import('./sounds');

    playCompletionSound('gentle');

    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        'Error loading notification sound',
        expect.objectContaining({ url: expect.stringContaining('gentle-completion') })
      )
    );
  });

  it('plays a sound on the next request after its first load failed', async () => {
    const started = installFakeAudio('gentle-start', 1);
    const { playStartSound } = await import('./sounds');
    playStartSound('gentle');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());

    playStartSound('gentle');

    await vi.waitFor(() => expect(started).toHaveLength(1));
    expect(started[0].url).toContain('gentle-start');
  });
});
