import { vi } from 'vitest';

const param = () => ({
  value: 0,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  setTargetAtTime: vi.fn(),
  cancelScheduledValues: vi.fn(),
});

const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });

export interface FakeSource {
  started: boolean;
  stoppedAt: number | null;
}

export const installFakeAmbientAudio = (): FakeSource[] => {
  const sources: FakeSource[] = [];

  const source = () => {
    const fake = {
      ...node(),
      started: false,
      stoppedAt: null as number | null,
      start: () => {
        fake.started = true;
      },
      stop: (at = 0) => {
        fake.stoppedAt = at;
      },
    };
    sources.push(fake);
    return fake;
  };

  class FakeAudioContext {
    currentTime = 0;
    sampleRate = 100;
    destination = {};
    createGain = () => ({ ...node(), gain: param() });
    createBiquadFilter = () => ({ ...node(), type: '', frequency: param(), Q: param() });
    createBuffer = () => ({ copyToChannel: vi.fn() });
    createBufferSource = () => ({ ...source(), buffer: null, loop: false });
    createOscillator = () => ({ ...source(), type: '', frequency: param() });
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);

  return sources;
};
