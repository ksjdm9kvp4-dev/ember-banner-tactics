// Ember Banner Tactics — tiny WebAudio sound effects, no audio files.
let ctx = null;
let enabled = true;

export function setSoundEnabled(on) { enabled = on; }
export function soundEnabled() { return enabled; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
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

function noise(dur, gain = 0.14, delay = 0) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const g = ac.createGain();
  g.gain.value = gain;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1400;
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, "triangle", 0.07); },
  move() { tone(300, 0.1, "triangle", 0.06, 420); },
  swing() { noise(0.14, 0.1); tone(900, 0.12, "sawtooth", 0.03, 300); },
  hit() { noise(0.18, 0.18); tone(150, 0.18, "square", 0.1, 70); },
  crit() { noise(0.24, 0.22); tone(1200, 0.2, "sawtooth", 0.08, 240); tone(180, 0.26, "square", 0.12, 60, 0.02); },
  miss() { tone(520, 0.16, "sine", 0.07, 240); },
  bow() { tone(1100, 0.1, "triangle", 0.06, 500); noise(0.08, 0.05, 0.03); },
  magic() { tone(440, 0.3, "sine", 0.1, 1180); tone(880, 0.34, "triangle", 0.06, 1760, 0.05); },
  blast() { noise(0.45, 0.26); tone(90, 0.45, "square", 0.16, 38); },
  heal() { tone(523, 0.22, "sine", 0.09); tone(659, 0.22, "sine", 0.09, null, 0.1); tone(784, 0.32, "sine", 0.09, null, 0.2); },
  death() { tone(320, 0.5, "sawtooth", 0.09, 60); noise(0.3, 0.1, 0.05); },
  turn() { tone(392, 0.14, "triangle", 0.09); tone(587, 0.2, "triangle", 0.09, null, 0.11); },
  enemyTurn() { tone(233, 0.2, "sawtooth", 0.07); tone(175, 0.3, "sawtooth", 0.07, null, 0.14); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, "triangle", 0.12, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, "triangle", 0.11, null, i * 0.2)); },
};
