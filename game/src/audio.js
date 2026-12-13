// Benteng Shadow — tiny WebAudio synth: every sound is generated, no assets.

let context = null;
let enabled = true;
let unlocked = false;

function ensureContext() {
  if (!unlocked) return null;
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, start, duration, type = 'sine', volume = 0.16, slideTo = null) {
  const ctx = ensureContext();
  if (!ctx || !enabled) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + start;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

function noiseBurst(start, duration, volume = 0.2, lowpass = 900) {
  const ctx = ensureContext();
  if (!ctx || !enabled) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(ctx.currentTime + start);
}

export const sound = {
  get enabled() { return enabled; },
  toggle() {
    enabled = !enabled;
    if (enabled) this.select();
    return enabled;
  },
  unlock() { unlocked = true; ensureContext(); },
  select() { tone(660, 0, 0.09, 'triangle', 0.1); tone(880, 0.05, 0.1, 'triangle', 0.08); },
  step() { noiseBurst(0, 0.07, 0.06, 500); },
  move() { tone(392, 0, 0.12, 'triangle', 0.09, 523); },
  sword() { noiseBurst(0, 0.16, 0.22, 2600); tone(1180, 0, 0.14, 'sawtooth', 0.05, 420); },
  bow() { tone(980, 0, 0.16, 'sine', 0.12, 340); noiseBurst(0.02, 0.08, 0.08, 3200); },
  magic() { tone(523, 0, 0.34, 'sine', 0.13, 1568); tone(784, 0.08, 0.3, 'triangle', 0.1, 2093); },
  explosion() { noiseBurst(0, 0.5, 0.34, 420); tone(140, 0, 0.45, 'sine', 0.24, 48); },
  heal() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.24, 'sine', 0.11)); },
  hurt() { tone(220, 0, 0.16, 'square', 0.08, 150); },
  miss() { noiseBurst(0, 0.12, 0.1, 3600); tone(740, 0, 0.12, 'sine', 0.06, 1180); },
  crit() { tone(1318, 0, 0.2, 'square', 0.09); tone(1760, 0.07, 0.26, 'square', 0.08); noiseBurst(0, 0.2, 0.2, 2400); },
  death() { tone(392, 0, 0.4, 'triangle', 0.14, 130); noiseBurst(0.05, 0.3, 0.14, 600); },
  turnPlayer() { [392, 523, 659].forEach((f, i) => tone(f, i * 0.08, 0.2, 'triangle', 0.11)); },
  turnEnemy() { [330, 262, 196].forEach((f, i) => tone(f, i * 0.1, 0.24, 'triangle', 0.11)); },
  victory() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, i * 0.14, 0.34, 'triangle', 0.14)); },
  defeat() { [392, 370, 330, 262].forEach((f, i) => tone(f, i * 0.2, 0.42, 'triangle', 0.13)); },
};
