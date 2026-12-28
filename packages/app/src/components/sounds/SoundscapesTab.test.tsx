import { createSelectorMock } from '@cuewise/test-utils';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSoundsStore } from '../../stores/sounds-store';
import { SoundscapesTab } from './SoundscapesTab';

vi.mock('../../stores/sounds-store', () => ({ useSoundsStore: vi.fn() }));

function mockRain({ isPlaying }: { isPlaying: boolean }) {
  vi.mocked(useSoundsStore).mockImplementation(
    createSelectorMock({
      activeSource: 'ambient',
      isPlaying,
      selectedAmbientSound: 'rain',
      ambientVolume: 50,
      playAmbient: vi.fn(),
      setAmbientVolume: vi.fn(),
    })
  );
}

describe('SoundscapesTab', () => {
  it.each([
    [true, 'Playing'],
    [false, 'Paused'],
  ])('labels the chosen sound by whether it is sounding (playing: %s)', (isPlaying, label) => {
    mockRain({ isPlaying });

    render(<SoundscapesTab />);

    expect(screen.getByRole('button', { name: /^Rain/ })).toHaveTextContent(label);
  });
});
