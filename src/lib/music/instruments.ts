/**
 * The band, synthesized with the Web Audio API: lute, recorder, shawm,
 * hurdy-gurdy, horn, bells, a bass viol and a frame-drum kit. Each voice is a
 * handful of oscillators and filters, built per note and thrown away after.
 * They take any BaseAudioContext, so an OfflineAudioContext can render them
 * for the timing checks.
 */
import { hz, type Drum } from './notation';
import type { InstrumentId } from './schedule';

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of white noise per context, shared by every hit. Seeded, so offline renders repeat exactly. */
function noise(ctx: BaseAudioContext): AudioBufferSourceNode {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = seed / 0x3fffffff - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

function osc(ctx: BaseAudioContext, type: OscillatorType, frequency: number, detune = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = frequency;
  o.detune.value = detune;
  return o;
}

/** Attack to `peak`, hold until `release` starts, then fade. Returns the node and when it's silent. */
function envelope(ctx: BaseAudioContext, at: number, peak: number, attack: number, holdUntil: number, release: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + attack);
  g.gain.setValueAtTime(peak, Math.max(at + attack, holdUntil));
  g.gain.setTargetAtTime(0, Math.max(at + attack, holdUntil), release / 4);
  return { gain: g, end: Math.max(at + attack, holdUntil) + release + 0.05 };
}

/** A plucked decay: fast attack, then a fall with time constant `decay`, damped at `damp`. */
function pluck(ctx: BaseAudioContext, at: number, peak: number, decay: number, damp: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.004);
  g.gain.setTargetAtTime(0, at + 0.004, decay);
  g.gain.setTargetAtTime(0, damp, 0.06);
  return { gain: g, end: Math.min(at + decay * 6, damp + 0.3) };
}

function vibrato(ctx: BaseAudioContext, at: number, end: number, rate: number, depthHz: number, delay: number, ...targets: OscillatorNode[]) {
  const lfo = osc(ctx, 'sine', rate);
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.linearRampToValueAtTime(0, at + delay);
  depth.gain.linearRampToValueAtTime(depthHz, at + delay + 0.25);
  lfo.connect(depth);
  for (const t of targets) depth.connect(t.frequency);
  lfo.start(at);
  lfo.stop(end);
}

function run(at: number, end: number, ...sources: AudioScheduledSourceNode[]) {
  for (const s of sources) {
    s.start(at);
    s.stop(end);
  }
}

type Voice = (ctx: BaseAudioContext, out: AudioNode, at: number, seconds: number, note: number, velocity: number, chord?: boolean) => void;

/** Gut strings, plucked: a bright saw and triangle whose filter closes as the note dies. */
const lute: Voice = (ctx, out, at, seconds, note, v, chord = false) => {
  const f = hz(note);
  const tone = filter(ctx, 'lowpass', Math.min(f * 9, 7000), 1.5);
  tone.frequency.setTargetAtTime(Math.max(f * 1.8, 300), at + 0.01, 0.12);
  const { gain, end } = pluck(ctx, at, 0.2 * v, 0.45, at + Math.max(seconds, 0.2) + 0.25);
  const a = osc(ctx, 'sawtooth', f);
  const b = osc(ctx, 'triangle', f, 5);
  a.connect(tone);
  b.connect(tone);
  tone.connect(gain).connect(out);
  run(at, end, a, b);
  if (chord) return;
  // The pick on the string (once per strum, not per string).
  const click = noise(ctx);
  const clickGain = pluck(ctx, at, 0.05 * v, 0.008, at + 0.03);
  click.connect(filter(ctx, 'bandpass', 2500, 1)).connect(clickGain.gain).connect(out);
  run(at, at + 0.06, click);
};

/** A recorder: nearly a pure tone, a breathy start, a scoop up to pitch and a late vibrato. */
const recorder: Voice = (ctx, out, at, seconds, note, v) => {
  const f = hz(note);
  const { gain, end } = envelope(ctx, at, 0.13 * v, 0.03, at + seconds - 0.03, 0.08);
  const a = osc(ctx, 'sine', f);
  a.frequency.setValueAtTime(f * 0.985, at);
  a.frequency.linearRampToValueAtTime(f, at + 0.04);
  const b = osc(ctx, 'triangle', f);
  const bGain = ctx.createGain();
  bGain.gain.value = 0.35;
  a.connect(gain);
  b.connect(bGain).connect(gain);
  gain.connect(out);
  vibrato(ctx, at, end, 5.4, f * 0.006, 0.18, a, b);
  run(at, end, a, b);
  const breath = noise(ctx);
  const chiff = ctx.createGain();
  chiff.gain.setValueAtTime(0, at);
  chiff.gain.linearRampToValueAtTime(0.05 * v, at + 0.01);
  chiff.gain.setTargetAtTime(0.008 * v, at + 0.02, 0.03);
  chiff.gain.setTargetAtTime(0, at + seconds - 0.03, 0.03);
  breath.connect(filter(ctx, 'bandpass', Math.min(f * 2, 8000), 2)).connect(chiff).connect(out);
  run(at, end, breath);
};

/** A shawm: a double reed, nasal and buzzy. Square and saw through a narrow band. */
const shawm: Voice = (ctx, out, at, seconds, note, v) => {
  const f = hz(note);
  const { gain, end } = envelope(ctx, at, 0.075 * v, 0.025, at + seconds - 0.03, 0.07);
  const band = filter(ctx, 'bandpass', Math.min(f * 3, 5000), 0.9);
  const soft = filter(ctx, 'lowpass', 3800);
  const a = osc(ctx, 'square', f);
  const b = osc(ctx, 'sawtooth', f, -6);
  a.connect(band);
  b.connect(band);
  band.connect(soft).connect(gain).connect(out);
  vibrato(ctx, at, end, 6, f * 0.004, 0.12, a, b);
  run(at, end, a, b);
};

/** A hurdy-gurdy drone: two buzzing saws, a wheel's slow swell, a body resonance. Accents add the rasp of the "dog". */
const gurdy: Voice = (ctx, out, at, seconds, note, v) => {
  const f = hz(note);
  const { gain, end } = envelope(ctx, at, 0.05 * v, 0.12, at + seconds - 0.05, 0.15);
  const body = filter(ctx, 'peaking', 1100, 1.5);
  body.gain.value = 8;
  const soft = filter(ctx, 'lowpass', 2600);
  const a = osc(ctx, 'sawtooth', f, -5);
  const b = osc(ctx, 'sawtooth', f, 6);
  a.connect(body);
  b.connect(body);
  body.connect(soft).connect(gain).connect(out);
  // The wheel's uneven turning: a slow wobble in loudness.
  const wheel = osc(ctx, 'sine', 3.1);
  const wobble = ctx.createGain();
  wobble.gain.value = 0.012 * v;
  wheel.connect(wobble).connect(gain.gain);
  run(at, end, a, b, wheel);
};

/** A natural horn: brassy saws with the filter opening as it swells (the same voice as the Castles fanfare). */
const horn: Voice = (ctx, out, at, seconds, note, v) => {
  const f = hz(note);
  const swell = 0.05;
  const tone = filter(ctx, 'lowpass', 400, 1.5);
  tone.frequency.setValueAtTime(400, at);
  tone.frequency.linearRampToValueAtTime(Math.min(f * 5, 6000), at + swell + 0.05);
  tone.frequency.linearRampToValueAtTime(Math.min(f * 3, 4000), at + Math.max(seconds, 0.2));
  const { gain, end } = envelope(ctx, at, 0.06 * v, swell, at + seconds - 0.04, 0.12);
  tone.connect(gain).connect(out);
  const voices = ([
    [1, -7],
    [1, 6],
    [0.5, 0],
  ] as const).map(([ratio, detune]) => {
    const o = osc(ctx, 'sawtooth', f * ratio, detune);
    // Lipping up to the note.
    o.frequency.setValueAtTime(f * ratio * 0.985, at);
    o.frequency.linearRampToValueAtTime(f * ratio, at + 0.05);
    o.connect(tone);
    return o;
  });
  vibrato(ctx, at, end, 5.2, f * 0.004, 0.2, ...voices);
  run(at, end, ...voices);
};

/** Hand bells / a glockenspiel: struck metal, inharmonic partials ringing out. */
const bells: Voice = (ctx, out, at, _seconds, note, v) => {
  const f = hz(note);
  for (const [ratio, level, decay] of [
    [1, 1, 0.5],
    [2.76, 0.35, 0.18],
    [5.4, 0.15, 0.07],
  ] as const) {
    if (f * ratio > 14000) continue;
    const o = osc(ctx, 'sine', f * ratio);
    const { gain, end } = pluck(ctx, at, 0.09 * v * level, decay, at + 4);
    o.connect(gain).connect(out);
    run(at, end, o);
  }
};

/** A bass viol, bowed: a dark saw with a soft attack. */
const viol: Voice = (ctx, out, at, seconds, note, v) => {
  const f = hz(note);
  const { gain, end } = envelope(ctx, at, 0.12 * v, 0.03, at + seconds - 0.05, 0.1);
  const tone = filter(ctx, 'lowpass', Math.min(f * 4, 900), 1);
  const a = osc(ctx, 'sawtooth', f);
  const b = osc(ctx, 'triangle', f * 2);
  const bGain = ctx.createGain();
  bGain.gain.value = 0.3;
  a.connect(tone);
  b.connect(bGain).connect(tone);
  tone.connect(gain).connect(out);
  run(at, end, a, b);
};

/** A falling sine: the body of every drum. */
function thump(ctx: BaseAudioContext, out: AudioNode, at: number, from: number, to: number, decay: number, peak: number) {
  const o = osc(ctx, 'sine', from);
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(to, at + decay);
  const { gain, end } = pluck(ctx, at, peak, decay / 2, at + decay * 3);
  o.connect(gain).connect(out);
  run(at, end, o);
}

/** Filtered noise: slaps, jingles, rattles. */
function hiss(ctx: BaseAudioContext, out: AudioNode, at: number, type: BiquadFilterType, frequency: number, q: number, decay: number, peak: number) {
  const n = noise(ctx);
  const { gain, end } = pluck(ctx, at, peak, decay, at + decay * 6);
  n.connect(filter(ctx, type, frequency, q)).connect(gain).connect(out);
  run(at, end, n);
}

function drum(ctx: BaseAudioContext, out: AudioNode, at: number, kind: Drum, v: number) {
  switch (kind) {
    case 'K':
      thump(ctx, out, at, 120, 58, 0.16, 0.55 * v);
      hiss(ctx, out, at, 'lowpass', 700, 0.7, 0.02, 0.12 * v);
      break;
    case 'k':
      thump(ctx, out, at, 140, 70, 0.12, 0.3 * v);
      break;
    case 's':
      thump(ctx, out, at, 260, 180, 0.05, 0.15 * v);
      hiss(ctx, out, at, 'bandpass', 1700, 1.2, 0.035, 0.3 * v);
      break;
    case 'b':
      thump(ctx, out, at, 85, 40, 0.3, 0.7 * v);
      hiss(ctx, out, at, 'lowpass', 400, 0.7, 0.06, 0.2 * v);
      break;
    case 'r':
      for (let i = 0; i < 4; i++) hiss(ctx, out, at + i * 0.028, 'bandpass', 2600, 0.8, 0.02, (0.12 + i * 0.03) * v);
      break;
    case 't':
      for (let i = 0; i < 2; i++) hiss(ctx, out, at + i * 0.012, 'highpass', 7000, 0.7, 0.025, 0.12 * v);
      break;
    case 'T':
      for (let i = 0; i < 5; i++) hiss(ctx, out, at + i * 0.018, 'highpass', 6500, 0.7, 0.03, (0.14 - i * 0.02) * v);
      break;
    case 'w':
      thump(ctx, out, at, 1250, 1150, 0.03, 0.22 * v);
      break;
    case 'W':
      thump(ctx, out, at, 900, 840, 0.03, 0.2 * v);
      break;
    case 'c':
      for (const f of [2793, 3951, 5165]) {
        const o = osc(ctx, 'sine', f);
        const { gain, end } = pluck(ctx, at, 0.035 * v, 0.5, at + 3);
        o.connect(gain).connect(out);
        run(at, end, o);
      }
      break;
  }
}

const voices: Record<Exclude<InstrumentId, 'drums'>, Voice> = { lute, recorder, shawm, gurdy, horn, bells, viol };

/** How much of each instrument goes to the hall's reverb. */
export const reverbSend: Record<InstrumentId, number> = { lute: 0.35, recorder: 0.5, shawm: 0.35, gurdy: 0.3, horn: 0.6, bells: 0.7, viol: 0.2, drums: 0.25 };

/** Plays one event: every note of a chord, or every drum of a hit. */
export function playEvent(ctx: BaseAudioContext, out: AudioNode, inst: InstrumentId, at: number, seconds: number, pitches: number[], drums: Drum[], velocity: number) {
  if (inst === 'drums') {
    for (const d of drums) drum(ctx, out, at, d, velocity);
    return;
  }
  // Chords share the loudness, so a three-note chord isn't three times as loud.
  const share = pitches.length > 1 ? velocity / Math.sqrt(pitches.length) : velocity;
  for (const [i, p] of pitches.entries()) voices[inst](ctx, out, at, seconds, p, share, i > 0);
}
