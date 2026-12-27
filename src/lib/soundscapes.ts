import { getAudioContext } from './audio';

export type SoundCategory = 'noise' | 'ambient';

export type SoundId =
  | 'brown'
  | 'pink'
  | 'white'
  | 'green'
  | 'grey'
  | 'rain'
  | 'birds'
  | 'ocean'
  | 'fire'
  | 'wind';

export interface SoundDefinition {
  id: SoundId;
  label: string;
  category: SoundCategory;
  description: string;
}

export const SOUNDS: ReadonlyArray<SoundDefinition> = [
  // Noise (5)
  { id: 'brown', label: 'Brown Noise', category: 'noise', description: 'Deep, warm low rumble' },
  { id: 'pink', label: 'Pink Noise', category: 'noise', description: 'Balanced, soft waterfall hiss' },
  { id: 'white', label: 'White Noise', category: 'noise', description: 'Crisp full-spectrum static' },
  { id: 'green', label: 'Green Noise', category: 'noise', description: 'Nature midrange hum' },
  { id: 'grey', label: 'Grey Noise', category: 'noise', description: 'Equal-loudness smooth tone' },
  // Ambient (5)
  { id: 'rain', label: 'Rain', category: 'ambient', description: 'Steady rainfall & soft drops' },
  { id: 'birds', label: 'Birds Chirping', category: 'ambient', description: 'Morning songbirds & breeze' },
  { id: 'ocean', label: 'Ocean Waves', category: 'ambient', description: 'Rolling shoreline swells' },
  { id: 'fire', label: 'Fireplace', category: 'ambient', description: 'Warm hearth & gentle crackle' },
  { id: 'wind', label: 'Night Wind', category: 'ambient', description: 'Drifting soft breeze' },
];

export function getSoundsByCategory(category: SoundCategory): ReadonlyArray<SoundDefinition> {
  return SOUNDS.filter((s) => s.category === category);
}

type NoiseBufferKind = 'white' | 'pink' | 'brown';

const bufferCache = new Map<string, AudioBuffer>();

function getNoiseBuffer(ctx: AudioContext, kind: NoiseBufferKind): AudioBuffer {
  const key = `${kind}:${ctx.sampleRate}`;
  const cached = bufferCache.get(key);
  if (cached) return cached;

  const durationSec = 4;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const fadeSamples = Math.min(2048, Math.floor(length * 0.05));

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    if (kind === 'white') {
      for (let i = 0; i < length; i++) {
        out[i] = (Math.random() * 2 - 1) * 0.35;
      }
    } else if (kind === 'pink') {
      // Paul Kellet's refined pink noise filter
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
        b6 = w * 0.115926;
      }
    } else {
      // Integrated leaky brown noise
      let last = 0;
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        out[i] = last * 1.45;
      }
    }

    // Crossfade loop seam to prevent clicks
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      const a = out[i] ?? 0;
      const b = out[tailIdx] ?? 0;
      out[tailIdx] = b * (1 - t) + a * t;
    }
  }

  bufferCache.set(key, buffer);
  return buffer;
}

interface ActiveGraph {
  id: SoundId;
  masterGain: GainNode;
  cleanup: () => void;
}

function buildSoundGraph(ctx: AudioContext, id: SoundId, volume: number): ActiveGraph {
  const masterGain = ctx.createGain();
  const now = ctx.currentTime;
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, volume), now + 0.25);
  masterGain.connect(ctx.destination);

  const sources: AudioScheduledSourceNode[] = [];
  const timers: number[] = [];
  const nodes: AudioNode[] = [masterGain];

  const addLoopingNoise = (kind: NoiseBufferKind): AudioBufferSourceNode => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, kind);
    src.loop = true;
    sources.push(src);
    nodes.push(src);
    return src;
  };

  if (id === 'brown') {
    const src = addLoopingNoise('brown');
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    src.connect(lp);
    lp.connect(masterGain);
    nodes.push(lp);
    src.start(now);
  } else if (id === 'pink') {
    const src = addLoopingNoise('pink');
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5500;
    src.connect(lp);
    lp.connect(masterGain);
    nodes.push(lp);
    src.start(now);
  } else if (id === 'white') {
    const src = addLoopingNoise('white');
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 8500;
    const trim = ctx.createGain();
    trim.gain.value = 0.55;
    src.connect(lp);
    lp.connect(trim);
    trim.connect(masterGain);
    nodes.push(lp, trim);
    src.start(now);
  } else if (id === 'green') {
    const src = addLoopingNoise('pink');
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 500;
    bp.Q.value = 0.85;
    const boost = ctx.createGain();
    boost.gain.value = 1.6;
    src.connect(bp);
    bp.connect(boost);
    boost.connect(masterGain);
    nodes.push(bp, boost);
    src.start(now);
  } else if (id === 'grey') {
    // Psychoacoustic inverse-mid scoop (gentle bass & treble lift)
    const src = addLoopingNoise('white');
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 260;
    lowShelf.gain.value = 8;
    const midDip = ctx.createBiquadFilter();
    midDip.type = 'peaking';
    midDip.frequency.value = 2800;
    midDip.Q.value = 0.8;
    midDip.gain.value = -9;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 9500;
    const trim = ctx.createGain();
    trim.gain.value = 0.5;
    src.connect(lowShelf);
    lowShelf.connect(midDip);
    midDip.connect(lp);
    lp.connect(trim);
    trim.connect(masterGain);
    nodes.push(lowShelf, midDip, lp, trim);
    src.start(now);
  } else if (id === 'rain') {
    const bed = addLoopingNoise('pink');
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 320;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 4200;
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.78;
    bed.connect(hp);
    hp.connect(lp);
    lp.connect(bedGain);
    bedGain.connect(masterGain);
    nodes.push(hp, lp, bedGain);
    bed.start(now);

    const scheduleDrop = (): void => {
      const t = ctx.currentTime + Math.random() * 0.05;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const baseFreq = 900 + Math.random() * 1900;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, t + 0.045);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.014 + Math.random() * 0.018, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.055);
    };
    timers.push(window.setInterval(() => {
      if (Math.random() < 0.7) scheduleDrop();
    }, 140));
  } else if (id === 'birds') {
    const breeze = addLoopingNoise('pink');
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480;
    bp.Q.value = 0.7;
    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.18;
    breeze.connect(bp);
    bp.connect(breezeGain);
    breezeGain.connect(masterGain);
    nodes.push(bp, breezeGain);
    breeze.start(now);

    const scheduleChirp = (): void => {
      const notes = 2 + Math.floor(Math.random() * 2);
      const startBase = ctx.currentTime + 0.02;
      const rootFreq = 2400 + Math.random() * 1500;
      for (let i = 0; i < notes; i++) {
        const t = startBase + i * (0.11 + Math.random() * 0.05);
        const dur = 0.075 + Math.random() * 0.045;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const f0 = rootFreq * (0.92 + Math.random() * 0.2);
        const f1 = f0 * (Math.random() > 0.45 ? 1.26 : 0.8);
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.055 + Math.random() * 0.03, t + dur * 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + dur + 0.01);
      }
    };

    scheduleChirp();
    timers.push(window.setInterval(() => {
      if (Math.random() < 0.65) scheduleChirp();
    }, 1150));
  } else if (id === 'ocean') {
    const src = addLoopingNoise('brown');
    const surf = addLoopingNoise('pink');
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.Q.value = 0.7;

    const swellGain = ctx.createGain();
    swellGain.gain.value = 0.65;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.11;
    const lfoFilterDepth = ctx.createGain();
    lfoFilterDepth.gain.value = 340;
    const lfoAmpDepth = ctx.createGain();
    lfoAmpDepth.gain.value = 0.28;

    lfo.connect(lfoFilterDepth);
    lfoFilterDepth.connect(lp.frequency);
    lfo.connect(lfoAmpDepth);
    lfoAmpDepth.connect(swellGain.gain);

    const surfTrim = ctx.createGain();
    surfTrim.gain.value = 0.35;

    src.connect(lp);
    surf.connect(surfTrim);
    surfTrim.connect(lp);
    lp.connect(swellGain);
    swellGain.connect(masterGain);

    sources.push(lfo);
    nodes.push(lp, swellGain, lfo, lfoFilterDepth, lfoAmpDepth, surfTrim);
    src.start(now);
    surf.start(now);
    lfo.start(now);
  } else if (id === 'fire') {
    const rumble = addLoopingNoise('brown');
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0.85;
    rumble.connect(lp);
    lp.connect(rumbleGain);
    rumbleGain.connect(masterGain);
    nodes.push(lp, rumbleGain);
    rumble.start(now);

    const whiteBuf = getNoiseBuffer(ctx, 'white');
    const scheduleCrackle = (): void => {
      const t = ctx.currentTime + Math.random() * 0.04;
      const pop = ctx.createBufferSource();
      pop.buffer = whiteBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 2400;
      bp.Q.value = 2.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14 + Math.random() * 0.16, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025 + Math.random() * 0.02);
      pop.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      pop.start(t, Math.random() * 2.5, 0.06);
    };

    timers.push(window.setInterval(() => {
      if (Math.random() < 0.55) scheduleCrackle();
    }, 180));
  } else if (id === 'wind') {
    const src = addLoopingNoise('pink');
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 440;
    bp.Q.value = 3.2;

    const swell = ctx.createGain();
    swell.gain.value = 0.9;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.075;
    const freqDepth = ctx.createGain();
    freqDepth.gain.value = 210;
    const ampDepth = ctx.createGain();
    ampDepth.gain.value = 0.35;

    lfo.connect(freqDepth);
    freqDepth.connect(bp.frequency);
    lfo.connect(ampDepth);
    ampDepth.connect(swell.gain);

    src.connect(bp);
    bp.connect(swell);
    swell.connect(masterGain);

    sources.push(lfo);
    nodes.push(bp, swell, lfo, freqDepth, ampDepth);
    src.start(now);
    lfo.start(now);
  }

  let cleaned = false;
  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    for (const timer of timers) {
      window.clearInterval(timer);
    }
    const stopAt = ctx.currentTime + 0.16;
    try {
      masterGain.gain.cancelScheduledValues(ctx.currentTime);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), ctx.currentTime);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    } catch {
      // Ignore if context is closed.
    }
    window.setTimeout(() => {
      for (const s of sources) {
        try {
          s.stop();
        } catch {
          // Ignore already stopped sources.
        }
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Ignore already disconnected nodes.
        }
      }
    }, 200);
  };

  return { id, masterGain, cleanup };
}

class SoundscapePlayer {
  private active: ActiveGraph | null = null;
  private volume = 0.55;

  getActiveId(): SoundId | null {
    return this.active?.id ?? null;
  }

  play(id: SoundId, volume?: number): boolean {
    if (typeof volume === 'number') {
      this.volume = Math.min(1, Math.max(0, volume));
    }
    try {
      const ctx = getAudioContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.stop();
      this.active = buildSoundGraph(ctx, id, this.volume);
      return true;
    } catch {
      return false;
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (!this.active) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      this.active.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume),
        ctx.currentTime,
        0.04
      );
    } catch {
      // Ignore audio context state errors.
    }
  }

  stop(): void {
    if (!this.active) return;
    const current = this.active;
    this.active = null;
    current.cleanup();
  }
}

export const soundscapePlayer = new SoundscapePlayer();
