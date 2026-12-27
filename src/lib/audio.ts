let audioCtx: AudioContext | null = null;

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (audioCtx) return audioCtx;
  const Ctor = window.AudioContext ?? (window as WebkitWindow).webkitAudioContext;
  if (!Ctor) return null;
  audioCtx = new Ctor();
  return audioCtx;
}

function scheduleBellTone(ctx: AudioContext, startTime: number, frequency: number): void {
  const fundamental = ctx.createOscillator();
  const fundamentalGain = ctx.createGain();
  fundamental.type = 'sine';
  fundamental.frequency.setValueAtTime(frequency, startTime);
  fundamentalGain.gain.setValueAtTime(0.0001, startTime);
  fundamentalGain.gain.linearRampToValueAtTime(0.12, startTime + 0.012);
  fundamentalGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.15);
  fundamental.connect(fundamentalGain);
  fundamentalGain.connect(ctx.destination);
  fundamental.start(startTime);
  fundamental.stop(startTime + 1.2);

  const overtone = ctx.createOscillator();
  const overtoneGain = ctx.createGain();
  overtone.type = 'triangle';
  overtone.frequency.setValueAtTime(frequency * 2, startTime);
  overtoneGain.gain.setValueAtTime(0.0001, startTime);
  overtoneGain.gain.linearRampToValueAtTime(0.032, startTime + 0.012);
  overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.65);
  overtone.connect(overtoneGain);
  overtoneGain.connect(ctx.destination);
  overtone.start(startTime);
  overtone.stop(startTime + 0.7);
}

export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  } catch {
    // AudioContext may be blocked or unavailable in restricted environments.
  }
}

export function playCompletionChime(kind: 'focus' | 'break'): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    if (kind === 'focus') {
      scheduleBellTone(ctx, now, 523.25);
      scheduleBellTone(ctx, now + 0.18, 659.25);
    } else {
      scheduleBellTone(ctx, now, 440);
    }
  } catch {
    // Gracefully ignore audio playback errors.
  }
}
