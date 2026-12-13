import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeAmbientAudio } from '../utils/__fixtures__/ambient-audio.fixtures';
import { ambientSoundPlayer } from '../utils/ambient-sounds';
import { useSoundsStore } from './sounds-store';

describe('switching soundscapes', () => {
  beforeEach(() => {
    installFakeAmbientAudio();
  });

  afterEach(() => {
    ambientSoundPlayer.stop();
    vi.unstubAllGlobals();
    useSoundsStore.setState(useSoundsStore.getInitialState());
  });

  it('plays the newly picked soundscape in place of the one playing', () => {
    const { playAmbient } = useSoundsStore.getState();

    playAmbient('rain');
    playAmbient('cafe');

    expect(ambientSoundPlayer.getCurrentSound()).toBe('cafe');
    expect(useSoundsStore.getState().selectedAmbientSound).toBe('cafe');
  });
});
