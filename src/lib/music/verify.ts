/**
 * Timing checks on offline renders, for /dev/music (you can't hear a seam in
 * a test runner, but you can measure one):
 *
 * - Seam: render three passes of a loop at a sample rate where one pass is a
 *   whole number of samples, and compare pass 2 with pass 3: their loudness
 *   envelopes must match and they must line up at a lag of 0 samples (no
 *   drift, gap or doubled note). Then look for a dip in loudness or a click
 *   across the join.
 * - Switch: render the question loop with and without intensity changes. The
 *   two must be identical up to the switch beat and differ from it on.
 * - Levels: peak and loudness of every track, to keep the mix even.
 */
import { compile, levelFor, secondsPerBeat, totalBeats } from './schedule';
import { exactRate, renderOffline } from './player';
import { castleStings, loops, stings } from './score';

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

function mono(buffer: AudioBuffer): Float32Array {
  const l = buffer.getChannelData(0);
  const r = buffer.getChannelData(1);
  const out = new Float32Array(l.length);
  for (let i = 0; i < l.length; i++) out[i] = (l[i] + r[i]) / 2;
  return out;
}

function rms(x: Float32Array, from = 0, to = x.length): number {
  let s = 0;
  for (let i = from; i < to; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, to - from));
}

function peak(x: Float32Array): number {
  let p = 0;
  for (const v of x) p = Math.max(p, Math.abs(v));
  return p;
}

export type SeamResult = { id: string; rate: number; loopSeconds: number; passDiffDb: number; envelopeDiffDb: number; lag: number; dipRatio: number; clickRatio: number; ok: boolean };

export async function checkSeam(id: string): Promise<SeamResult> {
  const t = loops.find((l) => l.id === id)!;
  const c = compile(t);
  const spb = secondsPerBeat(t);
  const rate = exactRate(id);
  const introSeconds = (c.intro?.beats ?? 0) * spb;
  const loopSeconds = c.body.beats * spb;
  const x = mono(await renderOffline(id, introSeconds + loopSeconds * 3, undefined, { rate }));
  const L = Math.round(loopSeconds * rate);
  const start2 = Math.round((introSeconds + loopSeconds) * rate);
  // Pass 2 against pass 3.
  let diff = 0;
  let sig = 0;
  for (let i = 0; i < L; i++) {
    const d = x[start2 + i] - x[start2 + L + i];
    diff += d * d;
    sig += x[start2 + i] * x[start2 + i];
  }
  const passDiffDb = db(Math.sqrt(diff / Math.max(sig, 1e-12)));
  // The waveforms differ by a hair (Chrome's automation clock has sub-sample
  // jitter at later times), so also compare what you'd hear: the loudness
  // envelope in 10 ms windows, and the lag that lines the passes up best.
  const env = Math.round(0.01 * rate);
  let envDiff = 0;
  let envSig = 0;
  for (let i = 0; i + env <= L; i += env) {
    const a = rms(x, start2 + i, start2 + i + env);
    const b = rms(x, start2 + L + i, start2 + L + i + env);
    envDiff += (a - b) ** 2;
    envSig += a * a;
  }
  const envelopeDiffDb = db(Math.sqrt(envDiff / Math.max(envSig, 1e-12)));
  let lag = 0;
  let best = -Infinity;
  const span = Math.min(L - 64, Math.round(2 * rate));
  for (let d = -32; d <= 32; d++) {
    let s = 0;
    for (let i = 32; i < span; i++) s += x[start2 + i] * x[start2 + L + i + d];
    if (s > best) [best, lag] = [s, d];
  }
  // Loudness in 30 ms windows across the seam into pass 3, against the whole pass.
  const win = Math.round(0.03 * rate);
  const seam = start2 + L;
  const windows: number[] = [];
  for (let i = start2; i + win < start2 + L; i += win) windows.push(rms(x, i, i + win));
  windows.sort((a, b) => a - b);
  const median = windows[Math.floor(windows.length / 2)];
  let lowest = Infinity;
  for (let i = seam - 4 * win; i < seam + 4 * win; i += win) lowest = Math.min(lowest, rms(x, i, i + win));
  // The largest sample-to-sample jump at the seam, against the largest anywhere in the pass.
  let jumpSeam = 0;
  let jumpAll = 0;
  for (let i = start2 + 1; i < start2 + L; i++) jumpAll = Math.max(jumpAll, Math.abs(x[i] - x[i - 1]));
  for (let i = seam - 64; i < seam + 64; i++) jumpSeam = Math.max(jumpSeam, Math.abs(x[i] - x[i - 1]));
  const dipRatio = lowest / median;
  const clickRatio = jumpSeam / jumpAll;
  return { id, rate, loopSeconds, passDiffDb, envelopeDiffDb, lag, dipRatio, clickRatio, ok: envelopeDiffDb < -30 && lag === 0 && dipRatio > 0.15 && clickRatio <= 1 };
}

export type SwitchResult = { level: number; beat: number; expectedSeconds: number; firstDifferenceSeconds: number; errorMs: number; ok: boolean };

/** Ramps the question loop up at two beats (as a 30 s timer would) and finds where the audio first changes. */
export async function checkSwitches(): Promise<SwitchResult[]> {
  const t = loops.find((l) => l.id === 'question')!;
  const spb = secondsPerBeat(t);
  const rate = 44100;
  // A 30 s question: 10 s left at 20 s, 5 s left at 25 s. Switch beats as the player would pick them.
  const switches = [20, 25].map((s) => ({ level: levelFor(30 - s), beat: Math.ceil(s / spb) }));
  const seconds = 30;
  const calm = mono(await renderOffline('question', seconds, [{ beat: 0, level: 0 }], { rate, limiter: false }));
  const results: SwitchResult[] = [];
  let changes = [{ beat: 0, level: 0 }];
  let from = 0;
  for (const s of switches) {
    changes = [...changes, s];
    const ramp = mono(await renderOffline('question', seconds, changes, { rate, limiter: false }));
    // Compare against the render with one fewer change, from the previous switch on.
    const before = results.length ? mono(await renderOffline('question', seconds, changes.slice(0, -1), { rate, limiter: false })) : calm;
    let first = -1;
    for (let i = from; i < ramp.length; i++)
      if (Math.abs(ramp[i] - before[i]) > 1e-4) {
        first = i;
        break;
      }
    const expectedSeconds = s.beat * spb;
    const firstDifferenceSeconds = first / rate;
    const errorMs = (firstDifferenceSeconds - expectedSeconds) * 1000;
    results.push({ level: s.level, beat: s.beat, expectedSeconds, firstDifferenceSeconds, errorMs, ok: first >= 0 && Math.abs(errorMs) < 2 });
    from = Math.round(expectedSeconds * rate);
  }
  return results;
}

export type LevelResult = { id: string; kind: string; seconds: number; peakDb: number; rmsDb: number };

export async function checkLevels(): Promise<LevelResult[]> {
  const out: LevelResult[] = [];
  for (const t of [...loops, ...stings, ...castleStings]) {
    const c = compile(t);
    const seconds = totalBeats(c) * secondsPerBeat(t) + (t.kind === 'sting' ? 1 : 0);
    const x = mono(await renderOffline(t.id, seconds, [{ beat: 0, level: (t.levels?.length ?? 1) - 1 }]));
    out.push({ id: t.id, kind: t.kind, seconds, peakDb: db(peak(x)), rmsDb: db(rms(x)) });
  }
  return out;
}
