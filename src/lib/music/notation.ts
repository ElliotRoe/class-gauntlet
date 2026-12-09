/**
 * The score's pattern notation, tracker style: one token per grid step.
 *
 *   D5  F#4  Bb3     a note (name, optional # or b, octave)
 *   D4+F4+A4         a chord: notes joined with +
 *   K  s  t  K+t     drum hits (see DRUMS)
 *   -                hold the previous note one more step
 *   .                rest
 *   |                a bar line: ignored, but checked against the bar length
 *
 * A token can end in ! (accent) or ? (soft). Patterns are plain strings, so
 * score.ts can build them with ordinary string helpers.
 */

export const DRUMS = {
  K: 'frame drum, low',
  k: 'frame drum, soft',
  s: 'frame drum slap',
  b: 'war drum',
  r: 'tabor rattle',
  t: 'tambourine tap',
  T: 'tambourine shake',
  w: 'woodblock tick',
  W: 'woodblock tock',
  c: 'finger cymbal',
} as const;
export type Drum = keyof typeof DRUMS;

export type NoteEvent = {
  /** Start, in beats from the start of the pattern. */
  beat: number;
  /** Length in beats (holds included). */
  length: number;
  /** MIDI note numbers, or drum letters. */
  pitches: number[];
  drums: Drum[];
  velocity: number;
};

const NOTE = /^([A-G])(#|b)?(-?\d)$/;
const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "A4" → 69. */
export function midi(name: string): number {
  const m = NOTE.exec(name);
  if (!m) throw new Error(`“${name}” is not a note`);
  return 12 * (Number(m[3]) + 1) + SEMITONE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export function hz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

export type Parsed = { events: NoteEvent[]; steps: number };

/**
 * Parses a pattern. `step` is the length of one token in beats; `stepsPerBar`,
 * when given, checks that every bar between | lines is exactly that long.
 */
export function parse(pattern: string, step: number, stepsPerBar?: number): Parsed {
  const events: NoteEvent[] = [];
  let steps = 0;
  let barStart = 0;
  let bar = 1;
  let last: NoteEvent | null = null;
  const checkBar = () => {
    const length = steps - barStart;
    if (stepsPerBar !== undefined && length !== stepsPerBar) throw new Error(`bar ${bar} has ${length} steps, not ${stepsPerBar}: “${pattern.trim().slice(0, 60)}…”`);
    barStart = steps;
    bar++;
  };
  for (const raw of pattern.trim().split(/\s+/)) {
    if (raw === '') continue;
    if (raw === '|') {
      checkBar();
      continue;
    }
    if (raw === '.') {
      last = null;
    } else if (raw === '-') {
      if (!last) throw new Error(`a hold (-) with no note before it, at step ${steps + 1}`);
      last.length += step;
    } else {
      let token = raw;
      let velocity = 0.8;
      if (token.endsWith('!')) [token, velocity] = [token.slice(0, -1), 1];
      else if (token.endsWith('?')) [token, velocity] = [token.slice(0, -1), 0.5];
      const pitches: number[] = [];
      const drums: Drum[] = [];
      for (const part of token.split('+')) {
        if (part in DRUMS) drums.push(part as Drum);
        else pitches.push(midi(part));
      }
      last = { beat: steps * step, length: step, pitches, drums, velocity };
      events.push(last);
    }
    steps++;
  }
  if (stepsPerBar !== undefined && steps > barStart) checkBar();
  return { events, steps };
}

/** `n` copies of a pattern, as one string. */
export function times(n: number, pattern: string): string {
  return Array.from({ length: n }, () => pattern).join(' | ');
}
