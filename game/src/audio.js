// audio.js — every sound is synthesized with WebAudio: no audio files, no
// network. Whistles, boot thumps, a crowd roar and UI clicks.
let ctx = null;
let muted = false;

export function setMuted(m) {
  muted = m;
}

export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type, gain, when = 0, slideTo = null) {
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain, filterFreq, when = 0) {
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  click() {
    tone(660, 0.07, 'triangle', 0.12);
  },
  kick(power = 0.5) {
    noise(0.09, 0.25 + power * 0.3, 300);
    tone(120, 0.1, 'sine', 0.35, 0, 55);
  },
  pass() {
    noise(0.06, 0.16, 500);
  },
  whistle(kind = 'short') {
    if (kind === 'long') {
      tone(2350, 0.5, 'square', 0.07);
      tone(2350, 0.7, 'square', 0.07, 0.55);
    } else if (kind === 'double') {
      tone(2350, 0.18, 'square', 0.07);
      tone(2350, 0.18, 'square', 0.07, 0.25);
    } else {
      tone(2350, 0.22, 'square', 0.07);
    }
  },
  cheer() {
    noise(1.6, 0.5, 900);
    noise(1.2, 0.3, 1400, 0.1);
    tone(523, 0.4, 'triangle', 0.06, 0.05);
    tone(659, 0.4, 'triangle', 0.06, 0.12);
    tone(784, 0.6, 'triangle', 0.07, 0.2);
  },
  groan() {
    noise(0.9, 0.25, 500);
  },
  save() {
    noise(0.25, 0.3, 700);
    tone(180, 0.2, 'sine', 0.25, 0, 90);
  },
  tackle() {
    noise(0.12, 0.3, 220);
  },
};
