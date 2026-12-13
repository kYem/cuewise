import { vi } from 'vitest';

export interface StartedSound {
  url: string;
  at: number;
}

interface FakeBuffer {
  url: string;
}

interface FakeAudioOptions {
  failingUrl?: string;
  failures?: number;
  hangingUrl?: string;
}

export const installFakeAudio = ({
  failingUrl,
  failures = Infinity,
  hangingUrl,
}: FakeAudioOptions = {}): StartedSound[] => {
  const started: StartedSound[] = [];
  let failuresLeft = failures;

  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (failingUrl && url.includes(failingUrl) && failuresLeft > 0) {
        failuresLeft -= 1;
        throw new Error('offline');
      }
      if (hangingUrl && url.includes(hangingUrl)) {
        return new Promise<never>(() => {});
      }
      return {
        ok: true,
        arrayBuffer: async () => new TextEncoder().encode(url).buffer,
      };
    })
  );

  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};

    createDynamicsCompressor() {
      const param = () => ({ value: 0 });
      return {
        threshold: param(),
        knee: param(),
        ratio: param(),
        attack: param(),
        release: param(),
        connect: vi.fn(),
      };
    }

    async decodeAudioData(data: ArrayBuffer): Promise<FakeBuffer> {
      return { url: new TextDecoder().decode(data) };
    }

    createBufferSource() {
      const source = {
        buffer: null as FakeBuffer | null,
        connect: vi.fn(),
        start: (at: number) => {
          started.push({ url: source.buffer?.url ?? '', at });
        },
      };
      return source;
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);

  return started;
};
