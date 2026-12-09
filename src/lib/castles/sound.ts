/**
 * Castles' sound effects, synthesized with the Web Audio API so there are no
 * files to fetch. Everything plays through one hall: a generated reverb and a
 * compressor, so effects sound full and sit together. They play on the
 * teacher's screen only, and the mute choice is remembered.
 *
 * Each attack has a wind-up: the cannon's ratchet as it cranks up and aims,
 * a bow's creak, a war horn and drums before a Stampede.
 */

import { music } from '../music/player';

const mutedKey = 'classgauntlet:castles-muted';

type Hall = { ctx: AudioContext; dry: GainNode; wet: GainNode; master: GainNode };
let hall: Hall | null = null;

export function isMuted(): boolean {
  try {
    return localStorage.getItem(mutedKey) === '1';
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean) {
  try {
    localStorage.setItem(mutedKey, muted ? '1' : '0');
  } catch {
    /* storage blocked: it stays as chosen until the page reloads */
  }
  if (hall) hall.master.gain.value = muted ? 0 : 0.8;
}

/** A stone-hall reverb: two seconds of decaying stereo noise. */
function impulse(ctx: AudioContext, seconds: number): AudioBuffer {
  const length = Math.ceil(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.6);
  }
  return buffer;
}

/** The hall for an effect. Every effect also pushes the game music down under it for `seconds`, so the two sound like one moment. */
function audio(seconds = 0.9, depth = 0.45): Hall | null {
  if (seconds > 0 && !isMuted()) music.duck(seconds, depth);
  return hall0();
}

/** The audio graph, made on first use (browsers allow sound only after a click, which every effect follows). */
function hall0(): Hall | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!hall) {
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = isMuted() ? 0 : 0.8;
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -18;
    squash.ratio.value = 4;
    squash.attack.value = 0.004;
    squash.release.value = 0.25;
    squash.connect(master).connect(ctx.destination);
    const dry = ctx.createGain();
    dry.connect(squash);
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 2.2);
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    wet.connect(reverb).connect(squash);
    hall = { ctx, dry, wet, master };
  }
  if (hall.ctx.state === 'suspended') void hall.ctx.resume();
  return hall;
}

/** Sends a node to the hall: straight out, and some into the reverb (`space`, 0–1+). */
function out(h: Hall, node: AudioNode, space = 0.5) {
  node.connect(h.dry);
  const send = h.ctx.createGain();
  send.gain.value = space;
  node.connect(send).connect(h.wet);
}

function noise(ctx: AudioContext, seconds: number): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  return source;
}

/** A gain envelope: rises to `peak` over `attack`, falls to silence by `at + length`. */
function env(ctx: AudioContext, at: number, peak: number, attack: number, length: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + Math.max(attack, 0.002));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  return gain;
}

function filter(ctx: AudioContext, type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

/** A falling sine: the body of every boom and thud. */
function thump(h: Hall, at: number, from: number, to: number, length: number, peak: number, space = 0.4) {
  const osc = h.ctx.createOscillator();
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.8);
  const gain = env(h.ctx, at, peak, 0.004, length);
  osc.connect(gain);
  out(h, gain, space);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/** A burst of filtered noise: smoke, rumble, dust, air. */
function burst(h: Hall, at: number, length: number, peak: number, type: BiquadFilterType, frequency: number, space = 0.5, attack = 0.005, q = 0.7) {
  const src = noise(h.ctx, length + 0.05);
  const gain = env(h.ctx, at, peak, attack, length);
  src.connect(filter(h.ctx, type, frequency, q)).connect(gain);
  out(h, gain, space);
  src.start(at);
}

/** One brass voice: three detuned saws and one an octave down, the filter opening as it swells. */
function brass(h: Hall, frequency: number, at: number, length: number, peak: number, swell = 0.08, space = 0.7) {
  const { ctx } = h;
  const tone = filter(ctx, 'lowpass', 500, 2);
  tone.frequency.setValueAtTime(500, at);
  tone.frequency.linearRampToValueAtTime(frequency * 5, at + swell + 0.06);
  tone.frequency.linearRampToValueAtTime(frequency * 3.5, at + length);
  const gain = env(ctx, at, peak, swell, length);
  tone.connect(gain);
  out(h, gain, space);
  const vibrato = ctx.createOscillator();
  vibrato.frequency.value = 5.2;
  for (const [ratio, detune] of [
    [1, -7],
    [1, 6],
    [1, 0],
    [0.5, 0],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(frequency * ratio * 0.985, at);
    osc.frequency.linearRampToValueAtTime(frequency * ratio, at + 0.06);
    osc.detune.value = detune;
    const depth = ctx.createGain();
    depth.gain.value = frequency * ratio * 0.006;
    vibrato.connect(depth).connect(osc.frequency);
    osc.connect(tone);
    osc.start(at);
    osc.stop(at + length + 0.1);
  }
  vibrato.start(at);
  vibrato.stop(at + length + 0.1);
}

/** A war drum: a deep pitched hit with a skin slap. */
function drum(h: Hall, at: number, peak = 0.9) {
  thump(h, at, 110, 48, 0.6, peak, 0.5);
  burst(h, at, 0.12, peak * 0.5, 'bandpass', 900, 0.4);
}

// ── Effects ──────────────────────────────────────────────────────────────

/** A herald's fanfare: the start of the siege, and the last castle standing. */
export function fanfare() {
  const h = audio(2, 0.3);
  if (!h) return;
  const t = h.ctx.currentTime + 0.03;
  const notes: [number, number, number][] = [
    [293.66, 0, 0.16],
    [293.66, 0.2, 0.12],
    [392, 0.34, 0.2],
    [493.88, 0.58, 0.2],
    [587.33, 0.82, 0.9],
  ];
  for (const [frequency, offset, length] of notes) brass(h, frequency, t + offset, length, 0.16, 0.03);
  for (const [frequency, offset] of [[146.83, 0.82], [196, 0.82]] as const) brass(h, frequency, t + offset, 0.9, 0.1, 0.05);
  drum(h, t + 0.82, 0.7);
}

/** A Stampede's call to charge: a deep war horn over war drums. About 2.2 s. */
export function warHorn() {
  const h = audio(2.4, 0.3);
  if (!h) return;
  const t = h.ctx.currentTime + 0.03;
  brass(h, 196, t, 1.0, 0.22, 0.25, 1);
  brass(h, 293.66, t + 1.0, 1.2, 0.24, 0.12, 1);
  brass(h, 146.83, t + 1.0, 1.2, 0.18, 0.12, 1);
  for (const at of [0, 0.5, 1.0, 1.25, 1.5, 1.75, 2.0]) drum(h, t + at, 0.8);
}

/** Thundering hooves, building as the charge closes in. */
export function thunder(seconds: number) {
  const h = audio(seconds + 0.3, 0.4);
  if (!h) return;
  const t = h.ctx.currentTime + 0.02;
  let at = 0;
  for (let i = 0; at < seconds; i++) {
    const loud = 0.35 + 0.45 * (at / seconds);
    thump(h, t + at, 90, 45, 0.18, loud, 0.25);
    burst(h, t + at, 0.09, loud * 0.6, 'lowpass', 1200, 0.2);
    at += i % 4 === 3 ? 0.16 : 0.07;
  }
  burst(h, t, seconds, 0.25, 'lowpass', 300, 0.3, seconds * 0.6);
}

/** The cannon cranking up from behind the keep and swinging round to aim: a ratchet over a straining winch. */
export function crank(seconds: number) {
  const h = audio(seconds + 0.3, 0.6);
  if (!h) return;
  const { ctx } = h;
  const t = ctx.currentTime + 0.02;
  for (let at = 0; at < seconds; at += 0.055) burst(h, t + at, 0.03, 0.35, 'bandpass', 2400 + Math.random() * 900, 0.15, 0.002, 4);
  const motor = ctx.createOscillator();
  motor.type = 'sawtooth';
  motor.frequency.setValueAtTime(55, t);
  motor.frequency.linearRampToValueAtTime(95, t + seconds);
  const gain = env(ctx, t, 0.12, 0.15, seconds + 0.1);
  motor.connect(filter(ctx, 'lowpass', 420, 3)).connect(gain);
  out(h, gain, 0.2);
  motor.start(t);
  motor.stop(t + seconds + 0.2);
  // A heavy clunk as it locks into place.
  thump(h, t + seconds, 160, 70, 0.2, 0.5, 0.3);
  burst(h, t + seconds, 0.06, 0.4, 'bandpass', 1500, 0.3);
}

/** A fizzing fuse. */
export function fuse(seconds: number) {
  const h = audio(seconds, 0.6);
  if (!h) return;
  const t = h.ctx.currentTime + 0.01;
  for (let at = 0; at < seconds; at += 0.025) burst(h, t + at, 0.02, 0.08 + Math.random() * 0.12, 'highpass', 4000, 0.1);
}

/** The cannon fires: a crack, a deep boom and rolling smoke. */
export function boom() {
  const h = audio(1.6, 0.3);
  if (!h) return;
  const t = h.ctx.currentTime + 0.01;
  burst(h, t, 0.08, 0.9, 'highpass', 1800, 0.6);
  thump(h, t, 120, 30, 1.3, 1, 0.8);
  burst(h, t, 1.1, 0.6, 'lowpass', 600, 1);
  burst(h, t + 0.05, 1.8, 0.25, 'lowpass', 180, 1.2, 0.2);
}

/** A cannonball whistling down. */
export function whistle(seconds: number) {
  const h = audio(seconds, 0.5);
  if (!h) return;
  const { ctx } = h;
  const t = ctx.currentTime + 0.01;
  const osc = ctx.createOscillator();
  osc.frequency.setValueAtTime(1400, t);
  osc.frequency.exponentialRampToValueAtTime(420, t + seconds);
  const gain = env(ctx, t, 0.06, seconds * 0.5, seconds);
  osc.connect(gain);
  out(h, gain, 0.6);
  osc.start(t);
  osc.stop(t + seconds + 0.05);
  burst(h, t, seconds, 0.12, 'bandpass', 2500, 0.4, seconds * 0.7, 3);
}

/** A big hit on stone: thud, rumble and tumbling rubble. `size` 0.5 (a Rogue's club) to 1.5 (a castle falling). */
export function crash(size = 1) {
  const h = audio(0.8 + 0.8 * size, 0.35);
  if (!h) return;
  const t = h.ctx.currentTime + 0.01;
  thump(h, t, 100, 32, 0.6 + 0.4 * size, Math.min(1, 0.6 * size + 0.3), 0.6);
  burst(h, t, 0.5 * size + 0.4, 0.5 * Math.min(1.4, size), 'lowpass', 900, 0.9);
  // Rubble: a scatter of stone clicks.
  for (let i = 0; i < 14 * size; i++) burst(h, t + 0.05 + Math.random() * (0.5 + 0.6 * size), 0.03, 0.15 + Math.random() * 0.2, 'bandpass', 1800 + Math.random() * 2500, 0.3, 0.002, 3);
  if (size >= 1.4) burst(h, t + 0.2, 2.2, 0.35, 'lowpass', 220, 1.2, 0.3);
}

/** A bow drawn back: a rising creak. */
export function creak(seconds: number) {
  const h = audio();
  if (!h) return;
  const t = h.ctx.currentTime + 0.01;
  for (let at = 0; at < seconds; at += 0.04) burst(h, t + at, 0.035, 0.05 + (0.12 * at) / seconds, 'bandpass', 700 + (900 * at) / seconds, 0.2, 0.003, 6);
}

/** The arrow loosed: a twang and a whoosh. */
export function loose() {
  const h = audio();
  if (!h) return;
  const { ctx } = h;
  const t = ctx.currentTime + 0.01;
  const string = ctx.createOscillator();
  string.type = 'triangle';
  string.frequency.setValueAtTime(330, t);
  string.frequency.exponentialRampToValueAtTime(180, t + 0.25);
  const gain = env(ctx, t, 0.35, 0.002, 0.3);
  string.connect(gain);
  out(h, gain, 0.4);
  string.start(t);
  string.stop(t + 0.35);
  const air = noise(ctx, 0.6);
  const band = filter(ctx, 'bandpass', 3500, 5);
  band.frequency.setValueAtTime(3500, t);
  band.frequency.exponentialRampToValueAtTime(600, t + 0.55);
  const whoosh = env(ctx, t + 0.02, 0.4, 0.08, 0.55);
  air.connect(band).connect(whoosh);
  out(h, whoosh, 0.5);
  air.start(t);
}

/** An arrow strikes stone. */
export function thunk() {
  const h = audio();
  if (!h) return;
  const t = h.ctx.currentTime + 0.01;
  thump(h, t, 220, 90, 0.18, 0.6, 0.3);
  burst(h, t, 0.1, 0.4, 'bandpass', 1200, 0.3);
}

/** The Shield rises out of the ground: a rushing sweep up into a shimmering chord. */
export function shieldUp() {
  const h = audio(2.2, 0.45);
  if (!h) return;
  const { ctx } = h;
  const t = ctx.currentTime + 0.01;
  const air = noise(ctx, 1.0);
  const band = filter(ctx, 'bandpass', 300, 3);
  band.frequency.setValueAtTime(300, t);
  band.frequency.exponentialRampToValueAtTime(3000, t + 0.8);
  const rush = env(ctx, t, 0.35, 0.5, 0.95);
  air.connect(band).connect(rush);
  out(h, rush, 0.6);
  air.start(t);
  for (const [i, frequency] of [293.66, 440, 587.33, 739.99, 880].entries()) {
    const osc = ctx.createOscillator();
    osc.frequency.value = frequency;
    osc.detune.value = (i % 2 ? 1 : -1) * 6;
    const gain = env(ctx, t + 0.4 + i * 0.05, 0.07, 0.3, 1.8);
    osc.connect(gain);
    out(h, gain, 1);
    osc.start(t + 0.4);
    osc.stop(t + 2.4);
  }
}

/** An attack hits the Shield: a deep clang and a glassy ring as it breaks. */
export function shieldHit() {
  const h = audio(1.6, 0.35);
  if (!h) return;
  const { ctx } = h;
  const t = ctx.currentTime + 0.01;
  thump(h, t, 140, 60, 0.4, 0.7, 0.6);
  for (const frequency of [587.33, 880, 1479.98, 2349.32]) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    const gain = env(ctx, t, 0.14, 0.002, 1.6);
    osc.connect(gain);
    out(h, gain, 1);
    osc.start(t);
    osc.stop(t + 1.7);
  }
  for (let i = 0; i < 10; i++) burst(h, t + 0.1 + Math.random() * 0.5, 0.05, 0.12, 'highpass', 5000, 0.8);
}

/** Rogues running: quick light feet. */
export function scamper(seconds: number) {
  const h = audio(seconds, 0.6);
  if (!h) return;
  const t = h.ctx.currentTime + 0.01;
  for (let at = 0; at < seconds; at += 0.11) burst(h, t + at + Math.random() * 0.02, 0.04, 0.18, 'bandpass', 1400, 0.2, 0.002, 2);
}

/** Rogues home again: footsteps closing in, a cheeky cheer, and the door thudding shut behind them. About 1.3 s. */
export function homecoming() {
  const h = audio(1.4, 0.5);
  if (!h) return;
  const { ctx } = h;
  const t = ctx.currentTime + 0.01;
  for (let at = 0, i = 0; at < 0.9; at += 0.1, i++) burst(h, t + at, 0.04, 0.12 + i * 0.03, 'bandpass', 1300, 0.2, 0.002, 2);
  // "Hey-hey!": two quick rising chirps.
  for (const [offset, from] of [[0.55, 380], [0.75, 460]] as const) {
    const voice = ctx.createOscillator();
    voice.type = 'triangle';
    voice.frequency.setValueAtTime(from, t + offset);
    voice.frequency.exponentialRampToValueAtTime(from * 1.6, t + offset + 0.12);
    const gain = env(ctx, t + offset, 0.16, 0.01, 0.16);
    voice.connect(filter(ctx, 'bandpass', 1100, 1.5)).connect(gain);
    out(h, gain, 0.5);
    voice.start(t + offset);
    voice.stop(t + offset + 0.2);
  }
  // The door: a creak, then a heavy wooden thud and a rattle of the latch.
  burst(h, t + 0.85, 0.25, 0.12, 'bandpass', 600, 0.3, 0.05, 8);
  thump(h, t + 1.1, 150, 60, 0.35, 0.7, 0.5);
  burst(h, t + 1.1, 0.12, 0.35, 'bandpass', 700, 0.4);
  burst(h, t + 1.2, 0.05, 0.18, 'bandpass', 3000, 0.3, 0.002, 6);
}

/** A Rogue's club on stone: a woody bonk. */
export function bonk() {
  const h = audio();
  if (!h) return;
  const t = h.ctx.currentTime + 0.01;
  thump(h, t, 320, 150, 0.15, 0.5, 0.3);
  burst(h, t, 0.06, 0.4, 'bandpass', 700, 0.3, 0.002, 2);
}

/** A soft bell when a new turn starts. */
export function chime() {
  const h = audio();
  if (!h) return;
  const { ctx } = h;
  const t = ctx.currentTime + 0.01;
  for (const [i, frequency] of [880, 1174.66].entries()) {
    const osc = ctx.createOscillator();
    osc.frequency.value = frequency;
    const gain = env(ctx, t + i * 0.12, 0.12, 0.01, 0.9);
    osc.connect(gain);
    out(h, gain, 0.8);
    osc.start(t + i * 0.12);
    osc.stop(t + 1.2);
  }
}

// ── The building intro ───────────────────────────────────────────────────
// Before the first question the castles go up while little builders run about:
// a construction bed (buildIntro), their grunts (workerGrunt), and a horn that
// calls the first question (horn). The game music is held silent under the bed
// and comes back in under the horn.

/** The bed keeps The Trial's pulse (132 bpm), so the horn and the question loop follow on in time. */
const buildEighth = 60 / 132 / 2;
let bed: { gain: GainNode; wet: GainNode; ctx: AudioContext } | null = null;

const jitter = (amount: number) => (Math.random() * 2 - 1) * amount;

/** A hammer on an anvil, tuned: a bright ping with an inharmonic overtone and a click. */
function anvil(h: Hall, at: number, frequency: number, peak: number) {
  const { ctx } = h;
  for (const [ratio, level, length] of [
    [1, 1, 0.35],
    [2.76, 0.35, 0.12],
  ] as const) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = frequency * ratio;
    const gain = env(ctx, at, peak * level, 0.002, length);
    osc.connect(gain);
    out(h, gain, 0.35);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
  burst(h, at, 0.02, peak * 0.8, 'highpass', 3000, 0.2, 0.001);
}

/** One stroke of a saw: a rasp of noise that rises (push) or falls (pull). */
function sawStroke(h: Hall, at: number, push: boolean, peak: number) {
  const { ctx } = h;
  const length = 0.17;
  const src = noise(ctx, length + 0.05);
  const band = filter(ctx, 'bandpass', push ? 1800 : 2600, 4);
  band.frequency.setValueAtTime(push ? 1800 : 2600, at);
  band.frequency.linearRampToValueAtTime(push ? 2600 : 1800, at + length);
  // The teeth: a fast flutter in the loudness.
  const teeth = ctx.createOscillator();
  teeth.frequency.value = 70 + jitter(10);
  const depth = ctx.createGain();
  depth.gain.value = 0.5;
  const rasp = ctx.createGain();
  rasp.gain.value = 0.5;
  teeth.connect(depth).connect(rasp.gain);
  const gain = env(ctx, at, peak, 0.04, length);
  src.connect(band).connect(rasp).connect(gain);
  out(h, gain, 0.25);
  src.start(at);
  teeth.start(at);
  teeth.stop(at + length + 0.05);
}

/** A block of stone set down. */
function stone(h: Hall, at: number, peak: number) {
  thump(h, at, 150, 70, 0.22, peak, 0.35);
  burst(h, at, 0.08, peak * 0.5, 'bandpass', 600, 0.3);
}

/** A wooden mallet on a beam. */
function mallet(h: Hall, at: number, peak: number) {
  thump(h, at, 620, 420, 0.07, peak, 0.3);
}

/**
 * The castles going up: hammers on anvils (D and A), saws, stones set down
 * and mallets, on a light beat that builds over about `seconds`. Holds the
 * game music silent until the horn. Returns stop(), for when the intro is
 * cut short; horn() stops it too.
 */
export function buildIntro(seconds = 5): () => void {
  music.hold(seconds + 6);
  stopBed(0.05);
  const h = audio(0, 1);
  if (!h) return () => music.release(0);
  const { ctx } = h;
  const gain = ctx.createGain();
  gain.connect(h.dry);
  const wet = ctx.createGain();
  wet.connect(h.wet);
  bed = { gain, wet, ctx };
  const site: Hall = { ...h, dry: gain, wet };
  const t = ctx.currentTime + 0.05;
  const eighths = Math.round(seconds / buildEighth);
  const D6 = 1174.66;
  const A5 = 880;
  for (let i = 0; i < eighths; i++) {
    const bar = Math.floor(i / 8);
    const step = i % 8;
    const at = t + i * buildEighth + jitter(0.008);
    const grow = 0.6 + 0.4 * Math.min(1, i / eighths / 0.6);
    // Stones on the strong beats, mallets on the last eighth.
    if (step === 0 || step === 4) stone(site, at, 0.45 * grow);
    if (step === 7) mallet(site, at, 0.25 * grow);
    // Hammers: a ring on D, answered on A; busier from the second bar.
    const hammers = bar === 0 ? [2, 6] : bar === 1 ? [2, 3, 6] : [1, 2, 3, 5, 6];
    if (hammers.includes(step)) anvil(site, at, step === 3 || step === 5 ? A5 : D6, (0.12 + jitter(0.03)) * grow);
    // Saws join in the second bar: push on the beat, pull on the off-beat.
    if (bar >= 1 && step % 2 === 0 && step !== 0) sawStroke(site, at, step % 4 === 2, 0.16 * grow);
    if (bar >= 1 && step % 2 === 1 && step !== 7) sawStroke(site, at, false, 0.1 * grow);
  }
  // Let the last ring fade, then let go of the nodes.
  const end = eighths * buildEighth + 1.5;
  setTimeout(() => {
    if (bed?.gain === gain) bed = null;
    gain.disconnect();
    wet.disconnect();
  }, end * 1000);
  return () => {
    stopBed(0.3);
    // A moment late, so a horn() straight after (the usual end) sets the music's return instead.
    music.release(0.3, 0.6);
  };
}

function stopBed(fade: number) {
  if (!bed) return;
  const now = bed.ctx.currentTime;
  for (const g of [bed.gain, bed.wet]) {
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0, now, fade / 4);
  }
  bed = null;
}

export type Grunt = 'hup' | 'grunt' | 'hey';
/** Vowels as two formants (Hz): where each grunt starts and ends. */
const grunts: Record<Grunt, { pitch: [number, number, number]; from: [number, number]; to: [number, number]; length: number; breath: boolean }> = {
  hup: { pitch: [1, 1.18, 1.1], from: [380, 950], to: [330, 850], length: 0.13, breath: true },
  hey: { pitch: [1, 1.25, 1.05], from: [520, 1800], to: [320, 2300], length: 0.26, breath: true },
  grunt: { pitch: [0.8, 0.78, 0.66], from: [620, 1150], to: [560, 1050], length: 0.18, breath: false },
};
let lastGrunt = 0;

/**
 * A little builder's grunt, "hup!" or "hey!": a small voice, pitched high so
 * it's cute. Each one varies its pitch, length and vowel. One at most every
 * 120 ms; leave out `kind` for a random one.
 */
export function workerGrunt(kind?: Grunt) {
  const h = audio(0.4, 0.7);
  if (!h) return;
  const { ctx } = h;
  if (ctx.currentTime - lastGrunt < 0.12) return;
  lastGrunt = ctx.currentTime;
  const g = grunts[kind ?? (['hup', 'hup', 'hey', 'grunt'] as const)[Math.floor(Math.random() * 4)]];
  const t = ctx.currentTime + 0.01;
  const f0 = 330 * (0.85 + Math.random() * 0.35);
  const length = g.length * (0.8 + Math.random() * 0.4);
  const shift = 0.92 + Math.random() * 0.16;
  const voiceAt = g.breath ? t + 0.035 : t;
  // "H": a breath on the vowel's upper formant before the voice.
  if (g.breath) burst(h, t, 0.06, 0.08, 'bandpass', g.from[1] * shift, 0.2, 0.01, 2);
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0 * g.pitch[0], voiceAt);
  osc.frequency.linearRampToValueAtTime(f0 * g.pitch[1], voiceAt + length * 0.4);
  osc.frequency.linearRampToValueAtTime(f0 * g.pitch[2], voiceAt + length);
  const gain = env(ctx, voiceAt, 0.45, 0.015, length);
  for (const [k, level] of [
    [0, 1],
    [1, 0.6],
  ] as const) {
    const formant = filter(ctx, 'bandpass', g.from[k] * shift, k ? 9 : 6);
    formant.frequency.setValueAtTime(g.from[k] * shift, voiceAt);
    formant.frequency.linearRampToValueAtTime(g.to[k] * shift, voiceAt + length);
    const mix = ctx.createGain();
    mix.gain.value = level;
    osc.connect(formant).connect(mix).connect(gain);
  }
  out(h, gain, 0.2);
  osc.start(voiceAt);
  osc.stop(voiceAt + length + 0.05);
}

/** The horn call, in step with Builders: Horn in the score (132 bpm, sixteenths). */
const hornNotes: [number, number, number][] = [
  [220, 0, 1],
  [220, 2, 1],
  [293.66, 3, 1],
  [369.99, 4, 2],
  [440, 6, 2],
  [587.33, 8, 6],
];
const hornMs = Math.round(16 * (buildEighth / 2) * 1000);

/**
 * The castles are built: a horn call (about 1.8 s) that leads into the first
 * question. Stops the construction bed and lets the game music back in as the
 * horn ends (the horn stands in for Hear Ye!). Returns the horn's length in ms.
 */
export function horn(): number {
  stopBed(0.25);
  const hornSeconds = hornMs / 1000;
  if (!music.muted) {
    // The band plays it, so it's in the same sound as the music it leads into.
    music.sting('build-horn', { force: true });
    music.release(hornSeconds - 0.3, 0.6);
    return hornMs;
  }
  music.release(0);
  const h = hall0();
  if (!h || isMuted()) return hornMs;
  const sixteenth = buildEighth / 2;
  const t = h.ctx.currentTime + 0.03;
  for (const [frequency, at, length] of hornNotes) brass(h, frequency, t + at * sixteenth, length * sixteenth + 0.05, 0.16, 0.03);
  for (const frequency of [146.83, 220, 369.99]) brass(h, frequency, t + 8 * sixteenth, 6 * sixteenth, 0.09, 0.05);
  drum(h, t + 8 * sixteenth, 0.7);
  return hornMs;
}
