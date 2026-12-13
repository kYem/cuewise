import { afterEach, describe, expect, it, vi } from 'vitest';
import { installFakeAmbientAudio } from './__fixtures__/ambient-audio.fixtures';
import { ambientSoundPlayer, createNoiseSamples } from './ambient-sounds';

const seededRandom = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe('ambient noise samples', () => {
  it('loops brown noise without a jump at the seam', () => {
    const samples = createNoiseSamples('brown', 4000, 500, seededRandom(7));
    const steps = samples.slice(1).map((sample, i) => Math.abs(sample - samples[i]));
    const largestStep = Math.max(...steps);

    expect(Math.abs(samples[0] - samples[samples.length - 1])).toBeLessThanOrEqual(largestStep);
  });
});

describe('ambient sound player', () => {
  afterEach(() => {
    ambientSoundPlayer.stop();
    vi.unstubAllGlobals();
  });

  it('starts a new sound straight after stopping the last one', () => {
    const sources = installFakeAmbientAudio();

    ambientSoundPlayer.play('rain');
    ambientSoundPlayer.stop();
    ambientSoundPlayer.play('brownNoise');

    expect(ambientSoundPlayer.getCurrentSound()).toBe('brownNoise');
    expect(sources.at(-1)).toMatchObject({ started: true, stoppedAt: null });
  });
});
