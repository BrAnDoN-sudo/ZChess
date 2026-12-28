let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  frequency: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  volume = 0.12,
  endFrequency?: number,
  delaySec = 0
): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + durationSec);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playMoveSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(230, 0.07, 'triangle', 0.14, 95);
}

export function playCaptureSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(170, 0.09, 'sawtooth', 0.1, 65);
  playTone(420, 0.04, 'triangle', 0.06, 180, 0.01);
}

export function playCheckSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(540, 0.09, 'sine', 0.11, 510);
  playTone(720, 0.12, 'triangle', 0.08, 660, 0.06);
}

export function playCastleSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(220, 0.06, 'triangle', 0.12, 100, 0);
  playTone(270, 0.07, 'triangle', 0.13, 120, 0.09);
}

export function playPromoteSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(440, 0.1, 'triangle', 0.11, 520, 0);
  playTone(660, 0.14, 'triangle', 0.1, 880, 0.07);
}

export function playGameEndSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(392, 0.14, 'triangle', 0.1, 392, 0);
  playTone(523.25, 0.16, 'triangle', 0.1, 523.25, 0.11);
  playTone(659.25, 0.28, 'triangle', 0.1, 659.25, 0.22);
}

export function playIllegalSound(enabled: boolean): void {
  if (!enabled) return;
  playTone(145, 0.09, 'square', 0.06, 110);
}
