import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeSource, installFakeAmbientAudio } from './__fixtures__/ambient-audio.fixtures';
import { createNoiseSamples } from './ambient-sounds';

const seededRandom = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

describe('ambient noise samples', () => {
  it('loops brown noise without a jump anywhere around the loop', () => {
    const samples = createNoiseSamples('brown', 4000, 500, seededRandom(7));
    const looped = [...samples, samples[0]];
    const steps = looped.slice(1).map((sample, i) => Math.abs(sample - looped[i]));

    expect(Math.max(...steps)).toBeLessThan(0.15);
  });
});

describe('ambient sound player', () => {
  let sources: FakeSource[];
  let player: typeof import('./ambient-sounds').ambientSoundPlayer;

  beforeEach(async () => {
    vi.resetModules();
    sources = installFakeAmbientAudio();
    ({ ambientSoundPlayer: player } = await import('./ambient-sounds'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts a new sound straight after stopping the last one', () => {
    player.play('rain');
    player.stop();
    player.play('brownNoise');

    expect(player.getCurrentSound()).toBe('brownNoise');
    expect(sources.at(-1)).toMatchObject({ started: true, stoppedAt: null });
  });

  it('lets a stopped sound fade out instead of cutting it off', () => {
    player.play('brownNoise');
    player.stop();

    expect(sources[0].stoppedAt).toBeGreaterThan(0.5);
  });
});
