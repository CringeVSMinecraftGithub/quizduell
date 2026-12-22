const MUTE_STORAGE_KEY = 'quizduell_sound_muted';

let audioCtx: AudioContext | null = null;
let mutedState: boolean | null = null;

export function isSoundMuted(): boolean {
  if (mutedState !== null) return mutedState;
  try {
    mutedState = typeof window !== 'undefined' && window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    mutedState = false;
  }
  return mutedState;
}

export function setSoundMuted(muted: boolean): void {
  mutedState = muted;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    }
  } catch {
    // Ignore storage errors
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.08, delay = 0): void {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + delay + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + delay);
  osc.stop(ctx.currentTime + delay + duration + 0.02);
}

export type SoundKind = 'pick' | 'correct' | 'wrong' | 'buzz' | 'challenge' | 'win' | 'tick';

export function playSound(kind: SoundKind): void {
  if (isSoundMuted()) return;
  try {
    if (kind === 'pick') {
      playTone(440, 0.09, 'triangle', 0.07);
      playTone(620, 0.12, 'triangle', 0.06, 0.06);
    } else if (kind === 'correct') {
      playTone(523.25, 0.14, 'triangle', 0.09, 0);
      playTone(659.25, 0.14, 'triangle', 0.09, 0.09);
      playTone(783.99, 0.25, 'triangle', 0.1, 0.18);
    } else if (kind === 'wrong') {
      playTone(230, 0.2, 'sawtooth', 0.06, 0);
      playTone(175, 0.3, 'sawtooth', 0.06, 0.13);
    } else if (kind === 'buzz') {
      playTone(690, 0.11, 'square', 0.06, 0);
      playTone(920, 0.16, 'square', 0.05, 0.05);
    } else if (kind === 'challenge') {
      playTone(480, 0.12, 'triangle', 0.08, 0);
      playTone(480, 0.12, 'triangle', 0.08, 0.16);
      playTone(720, 0.2, 'triangle', 0.08, 0.32);
    } else if (kind === 'win') {
      playTone(523.25, 0.16, 'triangle', 0.09, 0);
      playTone(659.25, 0.16, 'triangle', 0.09, 0.12);
      playTone(783.99, 0.18, 'triangle', 0.09, 0.24);
      playTone(1046.5, 0.38, 'triangle', 0.1, 0.38);
    } else if (kind === 'tick') {
      playTone(880, 0.045, 'sine', 0.055, 0);
    }
  } catch {
    // Ignore audio errors
  }
}
