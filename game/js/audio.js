// audio.js — every sound is synthesized with WebAudio. No files, no network.
let ctx = null;
let muted = false;
let crowdGain = null;
let crowdOn = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (crowdGain) crowdGain.gain.value = muted ? 0 : 0.05;
  return muted;
}

function audio() {
  if (!ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch (e) {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() {
  audio();
}

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, lowpass) {
  if (muted) return;
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = lowpass;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

export function playKick(power) {
  tone(150 + power * 60, 0.09, 'sine', 0.5, 55);
  noiseBurst(0.06, 0.25, 900);
}

export function playPass() {
  tone(320, 0.06, 'triangle', 0.25, 220);
}

export function playWhistle(long) {
  tone(2350, long ? 0.7 : 0.25, 'square', 0.12);
  tone(2480, long ? 0.7 : 0.25, 'square', 0.08);
}

export function playBicycle() {
  // Rising whoosh as the player flips, then a crack as the boot meets the ball.
  tone(300, 0.35, 'sawtooth', 0.12, 1400);
  setTimeout(() => tone(180, 0.12, 'sine', 0.6, 60), 320);
  noiseBurst(0.12, 0.3, 2400);
}

export function playGoalCheer() {
  noiseBurst(1.6, 0.5, 1400);
  tone(523, 0.5, 'triangle', 0.18);
  tone(659, 0.5, 'triangle', 0.18);
  tone(784, 0.8, 'triangle', 0.22);
}

export function playSave() {
  tone(200, 0.15, 'sine', 0.4, 90);
  noiseBurst(0.25, 0.2, 700);
}

export function playClick() {
  tone(700, 0.05, 'square', 0.12);
}

// Low crowd bed that swells after goals; starts only after a user gesture.
export function startCrowdBed() {
  const c = audio();
  if (!c || crowdOn) return;
  crowdOn = true;
  const len = c.sampleRate * 2;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 500;
  f.Q.value = 0.6;
  crowdGain = c.createGain();
  crowdGain.gain.value = muted ? 0 : 0.05;
  src.connect(f).connect(crowdGain).connect(c.destination);
  src.start();
}
