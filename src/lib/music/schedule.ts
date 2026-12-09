/**
 * The beat maths behind the music: compiling a track's patterns into events,
 * finding the events due in a stretch of time (looping without a seam), and
 * choosing the beat where an intensity change takes effect. Pure functions,
 * so they're unit-tested without any audio.
 */
import { parse, type NoteEvent } from './notation';

export type InstrumentId = 'lute' | 'recorder' | 'shawm' | 'gurdy' | 'horn' | 'bells' | 'viol' | 'drums';

export type Part = {
  inst: InstrumentId;
  /** Length of one token, in beats (0.5 = eighth notes in 4/4). */
  step: number;
  notes: string;
  /** Intensity levels this part plays at. Every level if left out. */
  levels?: number[];
  /** Loudness, 1 = the instrument's usual level. */
  gain?: number;
  /** Semitones. */
  transpose?: number;
};

export type Section = { bars: number; parts: Part[] };

export type Track = {
  id: string;
  title: string;
  kind: 'loop' | 'sting';
  /** Where it's used in the game. */
  use: string;
  key: string;
  bpm: number;
  beatsPerBar: number;
  /** Names of the intensity levels, lowest first (loops that ramp up only). */
  levels?: string[];
  /** Played once before the loop starts. */
  intro?: Section;
  /** The loop (or, for a sting, the whole thing, played once). */
  body: Section;
};

export type Event = NoteEvent & { inst: InstrumentId; gain: number; levels: number[] | null };
export type CompiledSection = { beats: number; events: Event[] };
export type Compiled = { track: Track; intro: CompiledSection | null; body: CompiledSection };

function compileSection(track: Track, section: Section, what: string): CompiledSection {
  const beats = section.bars * track.beatsPerBar;
  const events: Event[] = [];
  for (const [i, part] of section.parts.entries()) {
    const stepsPerBar = track.beatsPerBar / part.step;
    if (Math.abs(stepsPerBar - Math.round(stepsPerBar)) > 1e-9) throw new Error(`${track.id} ${what} part ${i + 1}: a bar isn't a whole number of steps`);
    let parsed;
    try {
      parsed = parse(part.notes, part.step, Math.round(stepsPerBar));
    } catch (e) {
      throw new Error(`${track.id} ${what} part ${i + 1} (${part.inst}): ${(e as Error).message}`);
    }
    const length = parsed.steps * part.step;
    const repeats = beats / length;
    if (Math.abs(repeats - Math.round(repeats)) > 1e-9) throw new Error(`${track.id} ${what} part ${i + 1} (${part.inst}) is ${length} beats, which doesn't divide the ${beats}-beat section`);
    for (let r = 0; r < Math.round(repeats); r++)
      for (const e of parsed.events)
        events.push({
          ...e,
          beat: e.beat + r * length,
          pitches: e.pitches.map((p) => p + (part.transpose ?? 0)),
          inst: part.inst,
          gain: part.gain ?? 1,
          levels: part.levels ?? null,
        });
  }
  events.sort((a, b) => a.beat - b.beat);
  return { beats, events };
}

export function compile(track: Track): Compiled {
  return { track, intro: track.intro ? compileSection(track, track.intro, 'intro') : null, body: compileSection(track, track.body, 'body') };
}

export function secondsPerBeat(track: Track): number {
  return 60 / track.bpm;
}

/** A sting's (or one pass of a loop's) length in beats, intro included. */
export function totalBeats(c: Compiled): number {
  return (c.intro?.beats ?? 0) + c.body.beats;
}

const EPS = 1e-6;

/**
 * Every event starting in [from, to) beats after the track began, with its
 * absolute beat. Loops repeat their body forever after the intro; stings play
 * once.
 */
export function eventsBetween(c: Compiled, from: number, to: number): { at: number; event: Event }[] {
  const out: { at: number; event: Event }[] = [];
  const take = (section: CompiledSection, offset: number) => {
    for (const event of section.events) {
      const at = offset + event.beat;
      if (at >= from - EPS && at < to - EPS) out.push({ at, event });
    }
  };
  const introBeats = c.intro?.beats ?? 0;
  if (c.intro && from < introBeats) take(c.intro, 0);
  const L = c.body.beats;
  if (c.track.kind === 'sting') {
    take(c.body, introBeats);
    return out;
  }
  const first = Math.max(0, Math.floor((from - introBeats) / L));
  const last = Math.floor((to - introBeats) / L);
  for (let k = first; k <= last; k++) take(c.body, introBeats + k * L);
  return out;
}

/** Intensity changes: the level in force from `beat` on. */
export type LevelChange = { beat: number; level: number };

export function levelAt(changes: LevelChange[], beat: number): number {
  let level = 0;
  for (const c of changes) if (c.beat <= beat + EPS) level = c.level;
  return level;
}

export function plays(event: Event, level: number): boolean {
  return event.levels === null || event.levels.includes(level);
}

/**
 * The beat a change of level takes effect: the first whole beat that hasn't
 * been handed to the audio clock yet. Everything already scheduled plays out,
 * so the switch lands on a beat and never cuts a note short.
 */
export function switchBeat(scheduledUntil: number): number {
  return Math.ceil(scheduledUntil - EPS);
}

/** The question loop's intensity for the seconds left: calm, then hurry under 10 s, then the last 5 s. */
export function levelFor(secondsLeft: number): number {
  if (secondsLeft <= 5) return 2;
  if (secondsLeft <= 10) return 1;
  return 0;
}
