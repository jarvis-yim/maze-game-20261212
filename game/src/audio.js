// Tiny WebAudio synth: no audio files, every sound is an oscillator blip.
// The context is created lazily on the first user gesture (browser policy)
// and everything is a no-op until then, so headless renders stay silent.

let ctx = null;
let muted = false;

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() { return muted; }

function tone(freq, dur, type, gain, slideTo, delay) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain || 0.12, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.025); },
  gem(n) { tone(880 + n * 60, 0.16, 'sine', 0.12, 1320 + n * 60); },
  key() { tone(659, 0.14, 'triangle', 0.14); tone(988, 0.22, 'triangle', 0.14, null, 0.1); },
  door() { tone(392, 0.3, 'triangle', 0.14, 784); tone(784, 0.35, 'sine', 0.1, null, 0.16); },
  hurt() { tone(320, 0.35, 'sawtooth', 0.13, 90); },
  warn() { tone(1175, 0.09, 'square', 0.05); },
  clear() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.14, null, i * 0.12));
  },
  over() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.13, null, i * 0.18));
  },
  click() { tone(740, 0.07, 'sine', 0.08); },
};
