import type { AmbientSoundType } from '@cuewise/shared';

type NoiseType = 'white' | 'brown';
type PlayableSound = Exclude<AmbientSoundType, 'none'>;

const NOISE_SECONDS = 8;
const LOOP_CROSSFADE_SECONDS = 0.5;
const FADE_IN_SECONDS = 1.5;
const FADE_OUT_SECONDS = 0.8;
const VOLUME_GLIDE_SECONDS = 0.05;

const MAX_AMBIENT_GAIN = 0.5;

const toGain = (volume: number): number => (volume / 100) * MAX_AMBIENT_GAIN;

/** Blends the samples past `length` into the head, so the loop point continues the waveform. */
export const createNoiseSamples = (
  type: NoiseType,
  length: number,
  crossfadeLength: number,
  random: () => number = Math.random
): Float32Array<ArrayBuffer> => {
  const raw = new Float32Array(length + crossfadeLength);
  let lastOut = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = random() * 2 - 1;
    if (type === 'white') {
      raw[i] = white;
    } else {
      lastOut = (lastOut + 0.02 * white) / 1.02;
      raw[i] = lastOut * 3.5;
    }
  }

  const samples = raw.slice(0, length);
  for (let i = 0; i < crossfadeLength; i++) {
    const t = (i / crossfadeLength) * (Math.PI / 2);
    samples[i] = raw[length + i] * Math.cos(t) + raw[i] * Math.sin(t);
  }
  return samples;
};

interface NoiseRecipe {
  noise: NoiseType;
  filter?: { type: BiquadFilterType; frequency: number; Q?: number };
  level?: number;
}

const NOISE_RECIPES: Record<Exclude<PlayableSound, 'ocean' | 'forest' | 'cafe'>, NoiseRecipe> = {
  rain: { noise: 'white', filter: { type: 'bandpass', frequency: 1000, Q: 0.5 } },
  whiteNoise: { noise: 'white', filter: { type: 'lowpass', frequency: 6000 }, level: 0.35 },
  brownNoise: { noise: 'brown' },
};

const CAFE_TALKERS = [
  { frequency: 450, syllablesPerSecond: 3.1 },
  { frequency: 700, syllablesPerSecond: 4.3 },
  { frequency: 1100, syllablesPerSecond: 5.2 },
  { frequency: 1600, syllablesPerSecond: 3.7 },
];

interface Output {
  ctx: AudioContext;
  master: GainNode;
  noiseBuffers: Map<NoiseType, AudioBuffer>;
}

type Sources = [AudioScheduledSourceNode, ...AudioScheduledSourceNode[]];

interface Voice {
  sound: PlayableSound;
  output: Output;
  gain: GainNode;
  sources: Sources;
}

class AmbientSoundPlayer {
  private output: Output | null = null;
  private voice: Voice | null = null;

  private getOutput(): Output {
    if (!this.output) {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.connect(ctx.destination);
      this.output = { ctx, master, noiseBuffers: new Map() };
    }
    return this.output;
  }

  private createNoise({ ctx, noiseBuffers }: Output, type: NoiseType): AudioBufferSourceNode {
    let buffer = noiseBuffers.get(type);
    if (!buffer) {
      const length = ctx.sampleRate * NOISE_SECONDS;
      buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      buffer.copyToChannel(
        createNoiseSamples(type, length, ctx.sampleRate * LOOP_CROSSFADE_SECONDS),
        0
      );
      noiseBuffers.set(type, buffer);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    return noise;
  }

  private createRecipeSound(
    output: Output,
    { noise: noiseType, filter, level = 1 }: NoiseRecipe,
    out: AudioNode
  ): Sources {
    const { ctx } = output;
    const noise = this.createNoise(output, noiseType);
    const trim = ctx.createGain();
    trim.gain.value = level;
    trim.connect(out);
    if (filter) {
      const biquad = ctx.createBiquadFilter();
      biquad.type = filter.type;
      biquad.frequency.value = filter.frequency;
      if (filter.Q !== undefined) {
        biquad.Q.value = filter.Q;
      }
      noise.connect(biquad);
      biquad.connect(trim);
    } else {
      noise.connect(trim);
    }
    return [noise];
  }

  private createOceanSound(output: Output, out: AudioNode): Sources {
    const { ctx } = output;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.2;
    lfo.type = 'sine';
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 200;

    const noise = this.createNoise(output, 'white');
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 800;
    filter.Q.value = 1;

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    noise.connect(filter);
    filter.connect(out);
    return [noise, lfo];
  }

  private createCafeSound(output: Output, out: AudioNode): Sources {
    const { ctx } = output;
    const noise = this.createNoise(output, 'white');
    const sources: Sources = [noise];
    for (const { frequency, syllablesPerSecond } of CAFE_TALKERS) {
      const voiceBand = ctx.createBiquadFilter();
      voiceBand.type = 'bandpass';
      voiceBand.frequency.value = frequency;
      voiceBand.Q.value = 2;
      const talker = ctx.createGain();
      talker.gain.value = 0.5;
      const syllables = ctx.createOscillator();
      syllables.frequency.value = syllablesPerSecond;
      const depth = ctx.createGain();
      depth.gain.value = 0.5;
      syllables.connect(depth);
      depth.connect(talker.gain);
      noise.connect(voiceBand);
      voiceBand.connect(talker);
      talker.connect(out);
      sources.push(syllables);
    }
    return sources;
  }

  private createForestSound(output: Output, out: AudioNode): Sources {
    const { ctx } = output;
    const wind = this.createNoise(output, 'white');
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 400;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.3;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(out);

    const birdFreqs = [800, 1200, 1600, 2000];
    for (const freq of birdFreqs) {
      setTimeout(() => {
        if (this.voice?.gain !== out) {
          return;
        }
        const osc = ctx.createOscillator();
        osc.frequency.value = freq;
        osc.type = 'sine';
        const birdGain = ctx.createGain();
        birdGain.gain.setValueAtTime(0, ctx.currentTime);
        birdGain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 0.05);
        birdGain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
        osc.connect(birdGain);
        birdGain.connect(out);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      }, Math.random() * 5000);
    }
    return [wind];
  }

  private createSources(sound: PlayableSound, output: Output, out: AudioNode): Sources {
    if (sound === 'ocean') {
      return this.createOceanSound(output, out);
    }
    if (sound === 'forest') {
      return this.createForestSound(output, out);
    }
    if (sound === 'cafe') {
      return this.createCafeSound(output, out);
    }
    return this.createRecipeSound(output, NOISE_RECIPES[sound], out);
  }

  play(soundType: AmbientSoundType, volume: number = 50) {
    if (soundType === 'none' || this.voice) {
      return;
    }

    const output = this.getOutput();
    const { ctx, master } = output;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(toGain(volume), now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + FADE_IN_SECONDS);
    gain.connect(master);

    const sources = this.createSources(soundType, output, gain);
    for (const source of sources) {
      source.start(now);
    }
    this.voice = { sound: soundType, output, gain, sources };
  }

  stop() {
    const { voice } = this;
    if (!voice) {
      return;
    }
    this.voice = null;

    const now = voice.output.ctx.currentTime;
    const end = now + FADE_OUT_SECONDS;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0, end);
    voice.sources[0].onended = () => voice.gain.disconnect();
    for (const source of voice.sources) {
      source.stop(end);
    }
  }

  setVolume(volume: number) {
    if (this.voice) {
      const { ctx, master } = this.voice.output;
      master.gain.setTargetAtTime(toGain(volume), ctx.currentTime, VOLUME_GLIDE_SECONDS);
    }
  }

  getIsPlaying(): boolean {
    return this.voice !== null;
  }

  getCurrentSound(): AmbientSoundType {
    return this.voice?.sound ?? 'none';
  }
}

export const ambientSoundPlayer = new AmbientSoundPlayer();
