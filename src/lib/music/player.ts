/**
 * Plays the score on the teacher's screen. It has its own AudioContext, hall
 * reverb, volume and mute (both remembered), kept apart from the Castles
 * sound effects in castles/sound.ts, and it sits under them: music is mixed
 * low, stings duck the loop, and `duck()` lets game effects push it down too.
 *
 * Timing: a look-ahead scheduler hands notes to the audio clock a fraction of
 * a second early, so loops repeat on the exact sample and an intensity change
 * lands on the next beat (see schedule.ts).
 */
import { playEvent, reverbSend } from './instruments';
import { compile, eventsBetween, levelAt, plays, secondsPerBeat, switchBeat, totalBeats, type Compiled, type InstrumentId, type LevelChange } from './schedule';
import { tracks } from './score';

const volumeKey = 'classgauntlet:music-volume';
const mutedKey = 'classgauntlet:music-muted';

// ── The mixer (shared by live playback and offline renders) ──────────────

/** `music` (ducking) feeds `held` (the Castles building intro holds the loop silent), which feeds `volume`. */
type Mixer = { ctx: BaseAudioContext; volume: GainNode; music: GainNode; held: GainNode; stings: GainNode; reverb: GainNode };

/** A small stone room: 1.6 s of decaying noise, seeded so renders repeat exactly. */
function impulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.ceil(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  let seed = 42;
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x3fffffff - 1) * Math.pow(1 - i / length, 3);
    }
  }
  return buffer;
}

function mixer(ctx: BaseAudioContext, level: number, limiter = true): Mixer {
  const volume = ctx.createGain();
  volume.gain.value = level;
  if (limiter) {
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -14;
    squash.knee.value = 6;
    squash.ratio.value = 6;
    squash.attack.value = 0.005;
    squash.release.value = 0.2;
    volume.connect(squash).connect(ctx.destination);
  } else volume.connect(ctx.destination);
  const held = ctx.createGain();
  held.connect(volume);
  const music = ctx.createGain();
  music.connect(held);
  const stings = ctx.createGain();
  stings.connect(volume);
  const convolver = ctx.createConvolver();
  convolver.buffer = impulse(ctx, 1.6);
  const reverb = ctx.createGain();
  reverb.gain.value = 0.35;
  reverb.connect(convolver).connect(volume);
  return { ctx, volume, music, held, stings, reverb };
}

// ── One track playing ────────────────────────────────────────────────────

type Playback = {
  compiled: Compiled;
  /** Audio-clock time of beat 0. */
  t0: number;
  /** Everything before this beat has been handed to the audio clock. */
  scheduledUntil: number;
  changes: LevelChange[];
  gain: GainNode;
  channels: Map<InstrumentId, GainNode>;
};

function startPlayback(m: Mixer, compiled: Compiled, bus: GainNode, t0: number, level = 0): Playback {
  const gain = m.ctx.createGain();
  gain.connect(bus);
  return { compiled, t0, scheduledUntil: 0, changes: [{ beat: 0, level }], gain, channels: new Map() };
}

function channel(m: Mixer, p: Playback, inst: InstrumentId): GainNode {
  let c = p.channels.get(inst);
  if (!c) {
    c = m.ctx.createGain();
    c.connect(p.gain);
    const send = m.ctx.createGain();
    send.gain.value = reverbSend[inst];
    c.connect(send).connect(m.reverb);
    p.channels.set(inst, c);
  }
  return c;
}

/** Hands the audio clock every note due before `untilBeat`. */
function scheduleUntil(m: Mixer, p: Playback, untilBeat: number) {
  if (untilBeat <= p.scheduledUntil) return;
  const spb = secondsPerBeat(p.compiled.track);
  for (const { at, event } of eventsBetween(p.compiled, p.scheduledUntil, untilBeat)) {
    if (!plays(event, levelAt(p.changes, at))) continue;
    playEvent(m.ctx, channel(m, p, event.inst), event.inst, p.t0 + at * spb, event.length * spb, event.pitches, event.drums, event.velocity * event.gain);
  }
  p.scheduledUntil = untilBeat;
}

const compiled = new Map<string, Compiled>();
function track(id: string): Compiled {
  let c = compiled.get(id);
  if (!c) {
    const t = tracks.find((t) => t.id === id);
    if (!t) throw new Error(`No track called “${id}”`);
    c = compile(t);
    compiled.set(id, c);
  }
  return c;
}

// ── Live playback ────────────────────────────────────────────────────────

export type Position = { track: string; beat: number; bar: number; beatInBar: number; level: number; inIntro: boolean };

function storedVolume(): number {
  try {
    const v = Number(localStorage.getItem(volumeKey));
    return localStorage.getItem(volumeKey) !== null && v >= 0 && v <= 1 ? v : 0.6;
  } catch {
    return 0.6;
  }
}

function storedMuted(): boolean {
  try {
    return localStorage.getItem(mutedKey) === '1';
  } catch {
    return false;
  }
}

/** Music sits under the effects: full volume on the slider is still well below them. */
const headroom = 0.7;
const loudness = (volume: number, muted: boolean) => (muted ? 0 : volume * volume * headroom);

/** One thing the music did: for the dev checks and /dev/music. */
export type MusicEvent = { at: number; what: 'play' | 'level' | 'stop' | 'sting' | 'hold' | 'release'; id?: string; level?: number; beat?: number };

class Music {
  /** The last 200 things it did (dev builds put the player on window.__music). */
  readonly events: MusicEvent[] = [];
  private record(e: Omit<MusicEvent, 'at'>) {
    this.events.push({ at: Date.now(), ...e });
    if (this.events.length > 200) this.events.shift();
  }
  private m: (Mixer & { ctx: AudioContext }) | null = null;
  private loop: Playback | null = null;
  private fading = new Set<Playback>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private volumeValue = storedVolume();
  private mutedValue = storedMuted();

  /** The audio graph, made on first use (browsers allow sound only after a click). */
  private audio() {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
    if (!this.m) this.m = mixer(new AudioContext({ latencyHint: 'playback' }), loudness(this.volumeValue, this.mutedValue)) as Mixer & { ctx: AudioContext };
    if (this.m.ctx.state === 'suspended') void this.m.ctx.resume();
    return this.m;
  }

  /** Makes (or wakes) the audio from a click, so browsers allow sound. Call it from the teacher's clicks. */
  unlock() {
    this.audio();
  }

  get volume() {
    return this.volumeValue;
  }
  set volume(v: number) {
    this.volumeValue = Math.min(1, Math.max(0, v));
    try {
      localStorage.setItem(volumeKey, String(this.volumeValue));
    } catch {
      /* storage blocked: it holds until the page reloads */
    }
    this.applyVolume();
  }

  get muted() {
    return this.mutedValue;
  }
  set muted(muted: boolean) {
    this.mutedValue = muted;
    try {
      localStorage.setItem(mutedKey, muted ? '1' : '0');
    } catch {
      /* as above */
    }
    this.applyVolume();
  }

  private applyVolume() {
    if (!this.m) return;
    this.m.volume.gain.setTargetAtTime(loudness(this.volumeValue, this.mutedValue), this.m.ctx.currentTime, 0.05);
  }

  /** Starts a loop (fading out whatever was playing). Playing the loop that's already on just sets its level. */
  play(id: string, level = 0) {
    const m = this.audio();
    if (!m) return;
    if (this.loop?.compiled.track.id === id) {
      this.setLevel(level);
      return;
    }
    this.fadeOut(0.35);
    this.loop = startPlayback(m, track(id), m.music, m.ctx.currentTime + 0.08, level);
    this.record({ what: 'play', id, level });
    this.tick();
    this.timer ??= setInterval(() => this.tick(), 25);
  }

  /** Stops the loop, fading over `seconds`. */
  stop(seconds = 0.4) {
    if (this.loop) this.record({ what: 'stop', id: this.loop.compiled.track.id });
    this.fadeOut(seconds);
    this.loop = null;
  }

  private fadeOut(seconds: number) {
    const p = this.loop;
    if (!p || !this.m) return;
    const now = this.m.ctx.currentTime;
    p.gain.gain.setTargetAtTime(0, now, seconds / 4);
    // No new notes after the fade, and let go of the nodes once it's silent.
    p.scheduledUntil = Infinity;
    this.fading.add(p);
    setTimeout(
      () => {
        p.gain.disconnect();
        this.fading.delete(p);
      },
      seconds * 1000 + 3000,
    );
  }

  /**
   * Changes the loop's intensity. It takes effect on the next beat not yet
   * scheduled (a quarter of a second away at most) and returns that beat.
   */
  setLevel(level: number): number | null {
    const p = this.loop;
    if (!p) return null;
    const max = (p.compiled.track.levels?.length ?? 1) - 1;
    level = Math.min(max, Math.max(0, level));
    if (levelAt(p.changes, Infinity) === level) return null;
    const beat = switchBeat(p.scheduledUntil);
    p.changes = [...p.changes.filter((c) => c.beat < beat), { beat, level }];
    this.record({ what: 'level', id: p.compiled.track.id, level, beat });
    return beat;
  }

  /** Until this audio-clock time the loop is held silent and the game's stings are left out (0: not held). */
  #heldUntil = 0;
  #releaseTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Holds the music silent for an intro (the Castles builders): the loop keeps
   * time underneath but can't be heard, and stings the game fires meanwhile
   * (Hear Ye!) are left out. It lets go by itself after `maxSeconds`.
   */
  hold(maxSeconds = 12) {
    const m = this.audio();
    if (!m) return;
    const now = m.ctx.currentTime;
    this.#heldUntil = now + maxSeconds;
    this.record({ what: 'hold' });
    m.held.gain.cancelScheduledValues(now);
    m.held.gain.setTargetAtTime(0, now, 0.12);
    if (this.#releaseTimer) clearTimeout(this.#releaseTimer);
    this.#releaseTimer = setTimeout(() => this.release(0, 0.6), maxSeconds * 1000);
  }

  /** Lets the held music back in `after` seconds from now, fading up over about `fade` seconds. */
  release(after = 0, fade = 0.4) {
    if (this.#releaseTimer) clearTimeout(this.#releaseTimer);
    this.#releaseTimer = null;
    if (!this.m || !this.#heldUntil) return;
    const now = this.m.ctx.currentTime;
    this.#heldUntil = now + after;
    this.record({ what: 'release' });
    const g = this.m.held.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.setTargetAtTime(1, now + after, fade / 4);
  }

  get held() {
    return !!this.m && this.m.ctx.currentTime < this.#heldUntil;
  }

  /** Plays a sting now, over the loop, ducking the loop under it. While the music is held only a `force`d sting plays. */
  sting(id: string, { force = false } = {}) {
    const m = this.audio();
    if (!m) return;
    if (this.held && !force) return;
    const c = track(id);
    this.record({ what: 'sting', id });
    const p = startPlayback(m, c, m.stings, m.ctx.currentTime + 0.02);
    scheduleUntil(m, p, totalBeats(c) + 1);
    const seconds = totalBeats(c) * secondsPerBeat(c.track);
    this.duck(seconds, 0.35);
    setTimeout(() => p.gain.disconnect(), seconds * 1000 + 3000);
  }

  #duck = { until: 0, depth: 1 };
  /** Pushes the loop down to `depth` for `seconds` (stings, and the Castles sound effects). Overlapping ducks keep the deeper and the longer. */
  duck(seconds: number, depth = 0.4) {
    if (!this.m) return;
    const g = this.m.music.gain;
    const now = this.m.ctx.currentTime;
    const d = this.#duck;
    if (now < d.until) {
      depth = Math.min(depth, d.depth);
      seconds = Math.max(seconds, d.until - now);
    }
    this.#duck = { until: now + seconds, depth };
    g.cancelScheduledValues(now);
    g.setTargetAtTime(depth, now, 0.03);
    g.setTargetAtTime(1, now + seconds, 0.25);
  }

  /** Where the loop is now, for the screen. */
  position(): Position | null {
    const p = this.loop;
    if (!p || !this.m) return null;
    const t = p.compiled.track;
    const beat = (this.m.ctx.currentTime - p.t0) / secondsPerBeat(t);
    if (beat < 0) return null;
    const intro = p.compiled.intro?.beats ?? 0;
    const inIntro = beat < intro;
    const local = inIntro ? beat : (beat - intro) % p.compiled.body.beats;
    return { track: t.id, beat, bar: Math.floor(local / t.beatsPerBar) + 1, beatInBar: Math.floor(local % t.beatsPerBar) + 1, level: levelAt(p.changes, beat), inIntro };
  }

  get playing(): string | null {
    return this.loop?.compiled.track.id ?? null;
  }

  private tick() {
    const m = this.m;
    const p = this.loop;
    if (!m || !p) {
      if (this.timer && !this.fading.size) {
        clearInterval(this.timer);
        this.timer = null;
      }
      return;
    }
    // A hidden tab only gets a timer about once a second, so look further ahead there.
    const ahead = typeof document !== 'undefined' && document.hidden ? 1.6 : 0.2;
    scheduleUntil(m, p, (m.ctx.currentTime + ahead - p.t0) / secondsPerBeat(p.compiled.track));
  }
}

/** The one music player, for the teacher's screen. */
export const music = new Music();
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __music: Music }).__music = music;

// ── Offline renders, for checking timing ─────────────────────────────────

/** The sample rate nearest 44.1 kHz at which one pass of the loop is a whole number of samples, so passes can be compared exactly. */
export function exactRate(id: string): number {
  const c = track(id);
  const seconds = c.body.beats * secondsPerBeat(c.track);
  for (let d = 0; d < 4000; d++)
    for (const rate of [44100 + d, 44100 - d]) {
      const samples = rate * seconds;
      if (Math.abs(samples - Math.round(samples)) < 1e-6) return rate;
    }
  return 44100;
}

/** Renders a track offline: `seconds` long, with intensity changes at the given beats. */
export async function renderOffline(id: string, seconds: number, changes: LevelChange[] = [{ beat: 0, level: 0 }], options: { rate?: number; limiter?: boolean; reverb?: boolean } = {}): Promise<AudioBuffer> {
  const rate = options.rate ?? 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
  const m = mixer(ctx, loudness(0.8, false), options.limiter ?? true);
  if (options.reverb === false) m.reverb.gain.value = 0;
  const c = track(id);
  const p = startPlayback(m, c, c.track.kind === 'sting' ? m.stings : m.music, 0);
  p.changes = changes;
  scheduleUntil(m, p, seconds / secondsPerBeat(c.track));
  return ctx.startRendering();
}
