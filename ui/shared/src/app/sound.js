// Sound effects, synthesized with the Web Audio API so the client ships no sound files.
// Browsers only start audio after a user gesture, so the context is created on first use
// after a click or key press.
import { store } from '../store.js';

let ctx = null;
function audio() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
window.addEventListener('pointerdown', () => audio(), { once: true });
window.addEventListener('keydown', () => audio(), { once: true });

function volume() { return store.settings.sound === false ? 0 : (store.settings.volume ?? 0.5); }

/** One tone with an envelope. */
function tone(freq, { at = 0, dur = 0.2, type = 'sine', gain = 0.3, slide = null } = {}) {
  const ac = audio(); const v = volume();
  if (!ac || !v) return;
  const t0 = ac.currentTime + at;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * v, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

/** A short burst of filtered noise, for impacts and whooshes. */
function noise({ at = 0, dur = 0.25, gain = 0.25, from = 2000, to = 300, q = 1 } = {}) {
  const ac = audio(); const v = volume();
  if (!ac || !v) return;
  const t0 = ac.currentTime + at;
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(from, t0); f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain * v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t0); src.stop(t0 + dur);
}

export const sfx = {
  cast() { tone(523, { dur: 0.25, type: 'triangle', gain: 0.18 }); tone(784, { at: 0.07, dur: 0.35, type: 'triangle', gain: 0.14 }); tone(1046, { at: 0.14, dur: 0.4, gain: 0.08 }); },
  land() { tone(110, { dur: 0.18, type: 'sine', gain: 0.35, slide: 70 }); noise({ dur: 0.12, gain: 0.12, from: 600, to: 200 }); },
  attack() { noise({ dur: 0.35, gain: 0.22, from: 400, to: 2400, q: 0.8 }); tone(196, { at: 0.05, dur: 0.3, type: 'sawtooth', gain: 0.06, slide: 294 }); },
  hit() { noise({ dur: 0.18, gain: 0.35, from: 1800, to: 200 }); tone(90, { dur: 0.22, gain: 0.4, slide: 50 }); },
  turn() { tone(392, { dur: 0.3, type: 'triangle', gain: 0.1 }); },
  myTurn() { tone(523, { dur: 0.3, type: 'triangle', gain: 0.14 }); tone(659, { at: 0.12, dur: 0.45, type: 'triangle', gain: 0.12 }); },
  // Dice rattling, then the clack of landing.
  rattle() { for (let i = 0; i < 6; i++) noise({ at: i * 0.11 + Math.random() * 0.04, dur: 0.05, gain: 0.16, from: 3200, to: 1400, q: 2 }); },
  dieLand() { noise({ dur: 0.08, gain: 0.3, from: 2600, to: 900, q: 1.5 }); tone(180, { dur: 0.1, gain: 0.18, slide: 120 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.6, type: 'triangle', gain: 0.16 })); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, { at: i * 0.18, dur: 0.6, type: 'sine', gain: 0.16 })); },
};
