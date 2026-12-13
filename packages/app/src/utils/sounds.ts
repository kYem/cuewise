import { type InboxSoundType, logger, type NotificationSoundType } from '@cuewise/shared';
import arrival from '../assets/sounds/arrival.mp3?url';
import bellCompletion from '../assets/sounds/bell-completion.mp3?url';
import bellStart from '../assets/sounds/bell-start.mp3?url';
import chimeCompletion from '../assets/sounds/chime-completion.mp3?url';
import chimeStart from '../assets/sounds/chime-start.mp3?url';
import digitalCompletion from '../assets/sounds/digital-completion.mp3?url';
import digitalStart from '../assets/sounds/digital-start.mp3?url';
import gentleCompletion from '../assets/sounds/gentle-completion.mp3?url';
import gentleStart from '../assets/sounds/gentle-start.mp3?url';

type SoundType = Exclude<NotificationSoundType, 'none'>;
type SoundKind = 'start' | 'completion';

interface Sound {
  url: string;
  lastNoteAt: number;
}

const SOUNDS: Record<SoundType, Record<SoundKind, Sound>> = {
  gentle: {
    start: { url: gentleStart, lastNoteAt: 0.15 },
    completion: { url: gentleCompletion, lastNoteAt: 0.32 },
  },
  chime: {
    start: { url: chimeStart, lastNoteAt: 0.12 },
    completion: { url: chimeCompletion, lastNoteAt: 0.26 },
  },
  bell: {
    start: { url: bellStart, lastNoteAt: 0 },
    completion: { url: bellCompletion, lastNoteAt: 0.26 },
  },
  digital: {
    start: { url: digitalStart, lastNoteAt: 0.1 },
    completion: { url: digitalCompletion, lastNoteAt: 0.18 },
  },
};

const ARRIVAL: Sound = { url: arrival, lastNoteAt: 0.48 };

const SCHEDULING_LEAD = 0.03;
const GAP_BEFORE_NEXT_SOUND = 0.55;

interface Output {
  ctx: AudioContext;
  limiter: AudioNode;
}

let output: Output | null = null;

const getOutput = (): Output => {
  if (!output) {
    const ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    limiter.connect(ctx.destination);
    output = { ctx, limiter };
  }
  return output;
};

/** A context made without a user gesture can start suspended; sounds scheduled on it stay silent. */
export const resumeAudio = async (): Promise<AudioContextState> => {
  const { ctx } = getOutput();
  if (ctx.state === 'suspended') {
    await Promise.race([ctx.resume(), new Promise((resolve) => setTimeout(resolve, 500))]);
  }
  return ctx.state;
};

const buffers = new Map<string, Promise<AudioBuffer>>();

const loadBuffer = (ctx: BaseAudioContext, url: string): Promise<AudioBuffer> => {
  const cached = buffers.get(url);
  if (cached) {
    return cached;
  }
  const loading = fetch(url).then(async (response) => {
    if (!response.ok) {
      throw new Error(`Sound ${url} responded ${response.status}`);
    }
    return ctx.decodeAudioData(await response.arrayBuffer());
  });
  loading.catch(() => buffers.delete(url));
  buffers.set(url, loading);
  return loading;
};

interface SoundRequest {
  sound: Sound;
  kind: SoundKind;
  started: Started;
}

const PLAY_ORDER_WITHIN_A_TICK: SoundKind[] = ['completion', 'start'];

const playTogether = async (requests: SoundRequest[]): Promise<void> => {
  const { ctx, limiter } = getOutput();
  const ordered = PLAY_ORDER_WITHIN_A_TICK.flatMap((kind) =>
    requests.filter((request) => request.kind === kind)
  );
  const loaded = await Promise.allSettled(
    ordered.map((request) => loadBuffer(ctx, request.sound.url))
  );

  let time = ctx.currentTime + SCHEDULING_LEAD;
  loaded.forEach((result, i) => {
    const { sound, started } = ordered[i];
    if (result.status === 'rejected') {
      logger.error('Error loading notification sound', { url: sound.url, error: result.reason });
      started(false);
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = result.value;
    source.connect(limiter);
    source.start(time);
    started(true);
    time += sound.lastNoteAt + GAP_BEFORE_NEXT_SOUND;
  });
};

let requested: SoundRequest[] = [];
let playing: Promise<void> = Promise.resolve();

const playRequested = (): void => {
  const requests = requested;
  requested = [];
  playing = playing
    .then(() => playTogether(requests))
    .catch((error: unknown) => {
      logger.error('Error playing notification sound', error);
      for (const request of requests) {
        request.started(false);
      }
    });
};

const isSoundType = (soundType: string): soundType is SoundType => Object.hasOwn(SOUNDS, soundType);

type Started = (played: boolean) => void;

const unobserved: Started = () => {};

const request = (sound: Sound, kind: SoundKind, started: Started): void => {
  requested.push({ sound, kind, started });
  if (requested.length === 1) {
    queueMicrotask(playRequested);
  }
};

const play = (
  soundType: NotificationSoundType,
  kind: SoundKind,
  started: Started = unobserved
): void => {
  if (!isSoundType(soundType)) {
    started(false);
    return;
  }
  request(SOUNDS[soundType][kind], kind, started);
};

const playInbox = (soundType: InboxSoundType, started: Started = unobserved): void => {
  if (soundType === 'arrival') {
    request(ARRIVAL, 'start', started);
    return;
  }
  play(soundType, 'start', started);
};

export const playStartSound = (soundType: NotificationSoundType = 'gentle'): void => {
  play(soundType, 'start');
};

export const playCompletionSound = (soundType: NotificationSoundType = 'gentle'): void => {
  play(soundType, 'completion');
};

/** Resolves once the sound is scheduled: false when it could not be loaded, or is 'none'. */
export const playInboxSound = (soundType: InboxSoundType): Promise<boolean> =>
  new Promise((started) => {
    playInbox(soundType, started);
  });

export const previewSound = (soundType: NotificationSoundType, kind: SoundKind): void => {
  play(soundType, kind);
};

export const previewInboxSound = (soundType: InboxSoundType): void => {
  playInbox(soundType);
};
