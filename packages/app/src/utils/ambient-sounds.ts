import type { AmbientSoundType } from '@cuewise/shared';

type NoiseType = 'white' | 'brown';
type PlayableSound = Exclude<AmbientSoundType, 'none'>;

const NOISE_SECONDS = 8;
const LOOP_CROSSFADE_SECONDS = 0.5;
const FADE_IN_SECONDS = 1.5;
const FADE_OUT_SECONDS = 0.8;
const VOLUME_GLIDE_SECONDS = 0.05;

const SOUND_LEVELS: Record<PlayableSound, number> = {
  rain: 1,
  ocean: 1,
  forest: 1,
  cafe: 1,
  whiteNoise: 0.35,
  brownNoise: 1,
};

const WHITE_NOISE_HIGH_CUT_HZ = 6000;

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

interface Voice {
  gain: GainNode;
  sources: AudioScheduledSourceNode[];
}

class AmbientSoundPlayer {
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voice: Voice | null = null;
  private currentSound: AmbientSoundType = 'none';

  private getOutput(): { ctx: AudioContext; master: GainNode } {
    if (!this.audioContext || !this.masterGain) {
      this.audioContext = new AudioContext();
      this.masterGain = this.audioContext.createGain();
      this.masterGain.connect(this.audioContext.destination);
    }
    return { ctx: this.audioContext, master: this.masterGain };
  }

  private createNoise(ctx: AudioContext, type: NoiseType): AudioBufferSourceNode {
    const length = ctx.sampleRate * NOISE_SECONDS;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    buffer.copyToChannel(
      createNoiseSamples(type, length, ctx.sampleRate * LOOP_CROSSFADE_SECONDS),
      0
    );
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    return noise;
  }

  private createRainSound(ctx: AudioContext, out: AudioNode): AudioScheduledSourceNode[] {
    const noise = this.createNoise(ctx, 'white');
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1000;
    filter.Q.value = 0.5;
    noise.connect(filter);
    filter.connect(out);
    return [noise];
  }

  private createOceanSound(ctx: AudioContext, out: AudioNode): AudioScheduledSourceNode[] {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.2;
    lfo.type = 'sine';
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 200;

    const noise = this.createNoise(ctx, 'white');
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

  private createForestSound(ctx: AudioContext, out: AudioNode): AudioScheduledSourceNode[] {
    const wind = this.createNoise(ctx, 'white');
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
        if (this.currentSound !== 'forest') {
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

  private createCafeSound(ctx: AudioContext, out: AudioNode): AudioScheduledSourceNode[] {
    const chatter = this.createNoise(ctx, 'brown');
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    filter.Q.value = 0.8;
    chatter.connect(filter);
    filter.connect(out);
    return [chatter];
  }

  private createWhiteNoise(ctx: AudioContext, out: AudioNode): AudioScheduledSourceNode[] {
    const noise = this.createNoise(ctx, 'white');
    const highCut = ctx.createBiquadFilter();
    highCut.type = 'lowpass';
    highCut.frequency.value = WHITE_NOISE_HIGH_CUT_HZ;
    noise.connect(highCut);
    highCut.connect(out);
    return [noise];
  }

  private createBrownNoise(ctx: AudioContext, out: AudioNode): AudioScheduledSourceNode[] {
    const noise = this.createNoise(ctx, 'brown');
    noise.connect(out);
    return [noise];
  }

  private createSources(
    soundType: PlayableSound,
    ctx: AudioContext,
    out: AudioNode
  ): AudioScheduledSourceNode[] {
    switch (soundType) {
      case 'rain':
        return this.createRainSound(ctx, out);
      case 'ocean':
        return this.createOceanSound(ctx, out);
      case 'forest':
        return this.createForestSound(ctx, out);
      case 'cafe':
        return this.createCafeSound(ctx, out);
      case 'whiteNoise':
        return this.createWhiteNoise(ctx, out);
      case 'brownNoise':
        return this.createBrownNoise(ctx, out);
    }
  }

  play(soundType: AmbientSoundType, volume: number = 50) {
    if (soundType === 'none' || this.voice) {
      return;
    }

    const { ctx, master } = this.getOutput();
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(toGain(volume), now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(SOUND_LEVELS[soundType], now + FADE_IN_SECONDS);
    gain.connect(master);

    this.currentSound = soundType;
    const sources = this.createSources(soundType, ctx, gain);
    for (const source of sources) {
      source.start(now);
    }
    this.voice = { gain, sources };
  }

  stop() {
    const voice = this.voice;
    if (!voice || !this.audioContext) {
      return;
    }
    this.voice = null;
    this.currentSound = 'none';

    const now = this.audioContext.currentTime;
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
    if (this.voice && this.audioContext && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        toGain(volume),
        this.audioContext.currentTime,
        VOLUME_GLIDE_SECONDS
      );
    }
  }

  getIsPlaying(): boolean {
    return this.voice !== null;
  }

  getCurrentSound(): AmbientSoundType {
    return this.currentSound;
  }
}

export const ambientSoundPlayer = new AmbientSoundPlayer();
