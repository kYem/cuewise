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
  lastNoteAtSeconds: number;
}

const RECORDINGS: Record<SoundType, Record<SoundKind, Sound>> = {
  gentle: {
    start: { url: gentleStart, lastNoteAtSeconds: 0.15 },
    completion: { url: gentleCompletion, lastNoteAtSeconds: 0.32 },
  },
  chime: {
    start: { url: chimeStart, lastNoteAtSeconds: 0.12 },
    completion: { url: chimeCompletion, lastNoteAtSeconds: 0.26 },
  },
  bell: {
    start: { url: bellStart, lastNoteAtSeconds: 0 },
    completion: { url: bellCompletion, lastNoteAtSeconds: 0.26 },
  },
  digital: {
    start: { url: digitalStart, lastNoteAtSeconds: 0.1 },
    completion: { url: digitalCompletion, lastNoteAtSeconds: 0.18 },
  },
};

const INBOX_ONLY_RECORDINGS: Record<Exclude<InboxSoundType, NotificationSoundType>, Sound> = {
  arrival: { url: arrival, lastNoteAtSeconds: 0.48 },
};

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
  if (cached !== undefined) {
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
}

const PLAY_ORDER_WITHIN_A_TICK: SoundKind[] = ['completion', 'start'];

const playTogether = async (requests: SoundRequest[]): Promise<void> => {
  const { ctx, limiter } = getOutput();
  const sounds = PLAY_ORDER_WITHIN_A_TICK.flatMap((kind) =>
    requests.filter((request) => request.kind === kind)
  ).map((request) => request.sound);
  const loaded = await Promise.allSettled(sounds.map((sound) => loadBuffer(ctx, sound.url)));

  let time = ctx.currentTime + SCHEDULING_LEAD;
  loaded.forEach((result, i) => {
    if (result.status === 'rejected') {
      logger.error('Error loading notification sound', result.reason, { url: sounds[i].url });
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = result.value;
    source.connect(limiter);
    source.start(time);
    time += sounds[i].lastNoteAtSeconds + GAP_BEFORE_NEXT_SOUND;
  });
};

let requested: SoundRequest[] = [];

const playRequested = (): void => {
  const requests = requested;
  requested = [];
  playTogether(requests).catch((error: unknown) =>
    logger.error('Error playing notification sound', error, {
      urls: requests.map((request) => request.sound.url),
    })
  );
};

const isKeyOf = <K extends string>(sounds: Record<K, unknown>, key: string): key is K =>
  Object.hasOwn(sounds, key);

const request = (sound: Sound, kind: SoundKind): void => {
  requested.push({ sound, kind });
  if (requested.length === 1) {
    queueMicrotask(playRequested);
  }
};

export const playSound = (soundType: string, kind: SoundKind): void => {
  if (isKeyOf(RECORDINGS, soundType)) {
    request(RECORDINGS[soundType][kind], kind);
  }
};

export const playStartSound = (soundType: NotificationSoundType = 'gentle'): void => {
  playSound(soundType, 'start');
};

export const playCompletionSound = (soundType: NotificationSoundType = 'gentle'): void => {
  playSound(soundType, 'completion');
};

export const playInboxSound = (soundType: InboxSoundType): void => {
  if (isKeyOf(INBOX_ONLY_RECORDINGS, soundType)) {
    request(INBOX_ONLY_RECORDINGS[soundType], 'start');
    return;
  }
  playSound(soundType, 'start');
};
