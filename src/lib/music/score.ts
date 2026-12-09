/**
 * Class Gauntlet's score. Every track is tracker-style text (see notation.ts):
 * one line per instrument, one token per grid step, bars between | lines.
 * This is the file to edit to change the music; /dev/music hot-reloads it and
 * `bun run test` checks every bar is the right length.
 *
 * Everything is centred on D, so the stings sit over any loop. Old modes keep
 * it medieval (Dorian for the questions and the siege, Mixolydian for the
 * lobby and the board); the victory is plain D major.
 */
import { times } from './notation';
import type { Track } from './schedule';

// ── Accompaniment helpers ────────────────────────────────────────────────

/** A lute arpeggio, one bar of eighths in 4/4: root, fifth, up to the top and back. */
const ARP8: Record<string, string> = {
  Dm: 'D3 A3 D4 F4 A4 F4 D4 A3',
  D: 'D3 A3 D4 F#4 A4 F#4 D4 A3',
  C: 'C3 G3 C4 E4 G4 E4 C4 G3',
  F: 'F2 C3 F3 A3 C4 A3 F3 C3',
  G: 'G2 D3 G3 B3 D4 B3 G3 D3',
  A: 'A2 E3 A3 C#4 E4 C#4 A3 E3',
};
const arp8 = (chords: string) => chords.split(' ').map((c) => ARP8[c]).join(' | ');

/** Jig accompaniment, one bar of 6/8: bass, rest, chord, bass, rest, chord. */
const JIG: Record<string, string> = {
  D: 'D3 . F#3+A3+D4 A2 . F#3+A3+D4',
  C: 'C3 . E3+G3+C4 G2 . E3+G3+C4',
  G: 'G2 . G3+B3+D4 D3 . G3+B3+D4',
  Em: 'E3 . E3+G3+B3 B2 . E3+G3+B3',
  CD: 'C3 . E3+G3+C4 D3 . F#3+A3+D4',
};
const jig = (chords: string) => chords.split(' ').map((c) => JIG[c]).join(' | ');

/** A lute arpeggio, one bar of eighths in 3/4. */
const ARP6: Record<string, string> = {
  G: 'G2 D3 G3 B3 G3 D3',
  F: 'F2 C3 F3 A3 F3 C3',
  C: 'C3 G3 C4 E4 C4 G3',
};
const arp6 = (chords: string) => chords.split(' ').map((c) => ARP6[c]).join(' | ');

// ── Loops ────────────────────────────────────────────────────────────────

const lobby: Track = {
  id: 'lobby',
  title: 'Gathering at the Gate',
  kind: 'loop',
  use: 'Lobby, every Game Mode: while students join and teams are made.',
  key: 'D Mixolydian, 6/8 jig',
  bpm: 108,
  beatsPerBar: 2,
  body: {
    bars: 16,
    parts: [
      {
        inst: 'recorder',
        step: 1 / 3,
        notes: `
          A4 D5 D5 F#5 E5 D5 | E5 C5 C5 G5 E5 C5 | A4 D5 D5 F#5 E5 D5 | E5 C5 E5 D5 - - |
          F#5 A5 F#5 G5 E5 C5 | E5 G5 E5 D5 C5 A4 | B4 D5 G5 D5 B4 G4 | C5 E5 C5 D5 - - |
          D6 - A5 F#5 - A5 | G5 - E5 C5 - E5 | F#5 E5 D5 A5 - F#5 | G5 F#5 E5 D5 - B4 |
          D6 - A5 F#5 - A5 | G5 - E5 C5 - G5 | E5 F#5 G5 A5 G5 E5 | C5 E5 C5 D5 - - |`,
      },
      { inst: 'lute', step: 1 / 3, gain: 0.8, notes: jig('D C D CD D C G CD D C D G D C Em CD') },
      { inst: 'gurdy', step: 1 / 3, gain: 0.7, notes: `${times(8, '. . . . . .')} | ${times(8, 'D3+A3 - - - - -')}` },
      { inst: 'drums', step: 1 / 3, notes: 'K . t s . t | K . t s . t | K . t s . t | K . k s t T' },
    ],
  },
};

const question: Track = {
  id: 'question',
  title: 'The Trial',
  kind: 'loop',
  use: 'Under every question in Champion, Classic, Peril! and Castles. Ramps up as the timer runs out.',
  key: 'D Dorian, 4/4',
  bpm: 132,
  beatsPerBar: 4,
  levels: ['Calm', 'Hurry (10 s left)', 'Last 5 seconds'],
  body: {
    bars: 8,
    parts: [
      {
        inst: 'recorder',
        step: 0.5,
        notes: `
          D5 - A4 - D5 E5 F5 - | E5 - C5 - E5 F5 G5 - | F5 E5 D5 - A4 - D5 - | B4 - G4 - D5 - B4 . |
          D5 - A4 - D5 E5 F5 G5 | A5 - G5 F5 C5 - F5 - | E5 - G5 - E5 D5 C5 E5 | D5 - - - . . E5 C5 |`,
      },
      {
        // The last seconds: a shawm doubles the tune an octave down.
        inst: 'shawm',
        step: 0.5,
        levels: [2],
        transpose: -12,
        gain: 0.8,
        notes: `
          D5 - A4 - D5 E5 F5 - | E5 - C5 - E5 F5 G5 - | F5 E5 D5 - A4 - D5 - | B4 - G4 - D5 - B4 . |
          D5 - A4 - D5 E5 F5 G5 | A5 - G5 F5 C5 - F5 - | E5 - G5 - E5 D5 C5 E5 | D5 - - - . . E5 C5 |`,
      },
      { inst: 'lute', step: 0.5, gain: 0.7, notes: arp8('Dm C Dm G Dm F C C') },
      { inst: 'viol', step: 1, notes: 'D3 - A2 - | C3 - G2 - | D3 - A2 - | G2 - D3 - | D3 - A2 - | F2 - C3 - | C3 - G2 - | C3 - E3 C3' },
      { inst: 'gurdy', step: 4, levels: [1, 2], gain: 0.8, notes: 'D3+A3' },
      { inst: 'drums', step: 0.5, levels: [0], notes: 'K . k . s . k .' },
      { inst: 'drums', step: 0.5, levels: [1], notes: 'K . k K s . k k' },
      { inst: 'drums', step: 0.5, levels: [1, 2], gain: 0.8, notes: 'T . t t T . t t' },
      { inst: 'drums', step: 0.5, levels: [2], notes: 'K+b k K k s k K s' },
      // The clock: tick-tock on every beat in the last seconds.
      { inst: 'drums', step: 0.5, levels: [2], notes: 'w . W . w . W .' },
    ],
  },
};

const board: Track = {
  id: 'board',
  title: 'The Board of Peril',
  kind: 'loop',
  use: 'Peril!: while a square is being picked. Light, so it sits under talk.',
  key: 'G Mixolydian, 3/4',
  bpm: 96,
  beatsPerBar: 3,
  body: {
    bars: 8,
    parts: [
      {
        inst: 'bells',
        step: 0.5,
        transpose: 12,
        gain: 0.8,
        notes: `
          G4 - B4 - D5 - | C5 - A4 - F4 A4 | B4 - D5 - G5 - | F5 - E5 D5 C5 - |
          E5 - G5 - E5 C5 | D5 - B4 - G4 - | A4 C5 F5 - E5 C5 | D5 - - - - - |`,
      },
      { inst: 'recorder', step: 3, gain: 0.55, notes: 'B4 | A4 | D5 | C5 | G4 | B4 | C5 | B4' },
      { inst: 'lute', step: 0.5, gain: 0.75, notes: arp6('G F G F C G F G') },
      { inst: 'drums', step: 0.5, gain: 0.7, notes: 'k . . t s . | k . . t s t' },
    ],
  },
};

const siege: Track = {
  id: 'siege',
  title: 'Siege Engines',
  kind: 'loop',
  use: 'Castles: the battle, while teams attack between questions.',
  key: 'D Dorian, 4/4, driving',
  bpm: 144,
  beatsPerBar: 4,
  body: {
    bars: 8,
    parts: [
      {
        inst: 'shawm',
        step: 0.5,
        transpose: -12,
        notes: `
          D5 . D5 E5 F5 - A5 - | A5 G5 F5 E5 F5 - C5 - | E5 . E5 F5 G5 - E5 C5 | D5 - A4 - D5 - . . |
          D5 . D5 E5 F5 - A5 - | C6 - A5 - F5 G5 A5 F5 | G5 - B5 - D6 - B5 G5 | A5 - E5 - C#5 - E5 - |`,
      },
      {
        inst: 'recorder',
        step: 0.5,
        gain: 0.45,
        notes: `
          D5 . D5 E5 F5 - A5 - | A5 G5 F5 E5 F5 - C5 - | E5 . E5 F5 G5 - E5 C5 | D5 - A4 - D5 - . . |
          D5 . D5 E5 F5 - A5 - | C6 - A5 - F5 G5 A5 F5 | G5 - B5 - D6 - B5 G5 | A5 - E5 - C#5 - E5 - |`,
      },
      {
        inst: 'horn',
        step: 0.5,
        gain: 0.8,
        notes: `
          D3+A3+D4 - - - . . D3+A3 . | F3+C4+F4 - - - . . F3+C4 . | C3+G3+C4 - - - . . C3+G3 . | D3+A3+D4 - - - . . D3+A3 . |
          D3+A3+D4 - - - . . D3+A3 . | F3+C4+F4 - - - . . F3+C4 . | G2+D3+G3 - - - . . G2+D3 . | A2+E3+A3+C#4 - - - . . A2+E3 . |`,
      },
      { inst: 'gurdy', step: 4, gain: 0.8, notes: 'D3+A3 | D3+A3 | C3+G3 | D3+A3 | D3+A3 | D3+A3 | D3+G3 | A2+E3' },
      { inst: 'viol', step: 1, notes: 'D3 D3 A2 D3 | F2 F2 C3 F2 | C3 C3 G2 C3 | D3 D3 A2 D3 | D3 D3 A2 D3 | F2 F2 C3 F2 | G2 G2 D3 G2 | A2 A2 E3 A2' },
      { inst: 'drums', step: 0.5, notes: 'b . k b s . k k | b . k b s . k k | b . k b s . k k | b . b . s s r! r!' },
      { inst: 'drums', step: 0.5, gain: 0.7, notes: 't t T t t t T t' },
    ],
  },
};

const victory: Track = {
  id: 'victory',
  title: 'Crowned!',
  kind: 'loop',
  use: 'Final standings, every Game Mode: a fanfare, then a celebration that loops until the teacher moves on.',
  key: 'D major, 4/4',
  bpm: 120,
  beatsPerBar: 4,
  intro: {
    bars: 2,
    parts: [
      { inst: 'horn', step: 0.5, notes: 'A3 . D4 . F#4 . A4 . | D5! - - - - - - .' },
      { inst: 'horn', step: 0.5, gain: 0.8, notes: 'D3 - - - - - - . | D3+A3+D4 - - - - - - .' },
      { inst: 'drums', step: 0.5, notes: 'b . . . b . b b | b+c! . . . k k s s' },
    ],
  },
  body: {
    bars: 8,
    parts: [
      {
        inst: 'recorder',
        step: 0.5,
        notes: `
          F#5 - A5 - D6 - A5 - | B5 - G5 - D5 - G5 B5 | A5 - C#6 - E6 - C#6 A5 | D6 - - - A5 - F#5 - |
          F#5 G5 A5 F#5 D5 - F#5 - | G5 A5 B5 G5 D5 - B4 - | C#5 D5 E5 C#5 A4 - E5 - | D5 - F#5 - D5 - . . |`,
      },
      { inst: 'bells', step: 4, gain: 0.7, notes: 'A6 | G6 | E6 | F#6 | A6 | B6 | A6 | D6' },
      { inst: 'horn', step: 2, gain: 0.5, notes: 'D3+A3 - | G2+D3 - | A2+E3 - | D3+A3 - | D3+A3 - | G2+D3 - | A2+E3 - | D3+A3 -' },
      { inst: 'lute', step: 0.5, gain: 0.7, notes: arp8('D G A D D G A D') },
      { inst: 'viol', step: 1, notes: 'D3 - A2 - | G2 - D3 - | A2 - E3 - | D3 - A2 - | D3 - A2 - | G2 - D3 - | A2 - E3 - | D3 - D3 -' },
      { inst: 'drums', step: 0.5, notes: 'K . s . K k s .' },
      { inst: 'drums', step: 0.5, gain: 0.7, notes: 't t T t t t T t' },
    ],
  },
};

// ── Stings ───────────────────────────────────────────────────────────────

const open: Track = {
  id: 'open',
  title: 'Hear Ye!',
  kind: 'sting',
  use: 'A question opens (before its loop starts).',
  key: 'D, horn call',
  bpm: 140,
  beatsPerBar: 4,
  body: {
    bars: 1,
    parts: [
      { inst: 'horn', step: 0.25, notes: 'A3 . D4 - A4! - - - - - - - . . . .' },
      { inst: 'horn', step: 0.25, gain: 0.7, notes: 'D3 . . . D3+A3 - - - - - - - . . . .' },
      { inst: 'drums', step: 0.25, notes: 'b . . . b+c . . . . . . . . . . .' },
    ],
  },
};

const correct: Track = {
  id: 'correct',
  title: 'Huzzah!',
  kind: 'sting',
  use: 'Right answer (or the reveal, when most of the class got it).',
  key: 'D major arpeggio',
  bpm: 150,
  beatsPerBar: 4,
  body: {
    bars: 1,
    parts: [
      { inst: 'bells', step: 0.25, notes: 'D5 F#5 A5 D6! - - - - - - - - . . . .' },
      { inst: 'lute', step: 0.25, notes: 'D4 F#4 A4 D4+F#4+A4+D5 - - - - - - - - . . . .' },
      { inst: 'horn', step: 0.25, gain: 0.7, notes: '. . . D4+F#4+A4 - - - - - - - . . . . .' },
      { inst: 'drums', step: 0.25, notes: 'k . . K+T . . . . . . . . . . . .' },
    ],
  },
};

const wrong: Track = {
  id: 'wrong',
  title: 'Alas',
  kind: 'sting',
  use: 'Wrong answer. Kept gentle: a shrug, not a jeer, since it can land on one student.',
  key: 'D minor, falling',
  bpm: 140,
  beatsPerBar: 4,
  body: {
    bars: 1,
    parts: [
      { inst: 'recorder', step: 0.25, notes: 'A5 - - F5 - - D5 - - - - - . . . .' },
      { inst: 'lute', step: 0.25, gain: 0.8, notes: 'D4+F4+A4 . . . . . D3 . . . . . . . . .' },
      { inst: 'viol', step: 0.25, gain: 0.8, notes: '. . . . . . D3 - - - - - . . . .' },
      { inst: 'drums', step: 0.25, gain: 0.7, notes: '. . . . . . k . . . . . . . . .' },
    ],
  },
};

const timeup: Track = {
  id: 'timeup',
  title: "Time's Up!",
  kind: 'sting',
  use: 'The timer runs out (the question loop stops on it).',
  key: 'D, falling horn',
  bpm: 140,
  beatsPerBar: 4,
  body: {
    bars: 1,
    parts: [
      { inst: 'horn', step: 0.25, notes: 'D5! - - - A4 - - - D4 - - - - - - .' },
      { inst: 'horn', step: 0.25, gain: 0.7, notes: '. . . . . . . . D3+A3 - - - - - - .' },
      { inst: 'bells', step: 0.25, gain: 0.8, notes: 'D6 . . . A5 . . . D5 . . . . . . .' },
      { inst: 'drums', step: 0.25, notes: 'b . . . b . . . b+c . . . . . . .' },
    ],
  },
};

// ── Castles' big moments ─────────────────────────────────────────────────
// Each starts on its hit: fire it on the animation's impact frame (or, for
// the two wind-ups, on the launch), next to the sound effect it goes with.

const sting = (id: string, title: string, use: string, key: string, bpm: number, beatsPerBar: number, parts: Track['body']['parts']): Track => ({
  id,
  title,
  kind: 'sting',
  use,
  key,
  bpm,
  beatsPerBar,
  body: { bars: 1, parts },
});

const castleStings: Track[] = [
  sting('cannon-fire', 'Cannon: Fire!', 'Castles: the cannon fires (on the boom, before the ball flies).', 'D, horn stab', 120, 2, [
    { inst: 'horn', step: 0.25, notes: 'D3+A3! - . . . . . .' },
    { inst: 'drums', step: 0.25, notes: 'b . k . . . . .' },
  ]),
  sting('cannon-hit', 'Cannon: Direct Hit', 'Castles: the cannonball lands (2 Bricks).', 'D major, horns and bells', 120, 4, [
    { inst: 'horn', step: 0.25, notes: 'D4+F#4+A4! - - - - - . . A3+D4 - - - - - - .' },
    { inst: 'bells', step: 0.25, gain: 0.8, notes: 'D6 . A5 . F#5 . D5 . . . . . . . . .' },
    { inst: 'viol', step: 0.25, notes: 'D3 - - - - - - - . . . . . . . .' },
    { inst: 'drums', step: 0.25, notes: 'b+c! . . . k . k . b . . . . . . .' },
  ]),
  sting('arrow-hit', 'Arrow: Thunk', 'Castles: the Steal’s arrow strikes (1 Brick).', 'D, bells and lute', 140, 2, [
    { inst: 'bells', step: 0.25, notes: 'A5! D6 - - - - . .' },
    { inst: 'lute', step: 0.25, notes: 'D4+A4 . . F#4 - - . .' },
    { inst: 'drums', step: 0.25, notes: 's . k . . . . .' },
  ]),
  sting('rogues-bash', 'Rogues: Bash!', 'Castles: the Rogue band’s first club lands. Cheeky, not cruel.', 'D minor, shawm and woodblocks', 150, 3, [
    { inst: 'shawm', step: 0.25, gain: 1.4, notes: 'D4 . F4 . D4 . A3 - - . . .' },
    { inst: 'drums', step: 0.25, notes: 'W . w . W . k . . . . .' },
  ]),
  sting('stampede-earned', 'Stampede Earned!', 'Castles: three right in a row earns a Stampede.', 'D major, rising horns', 140, 4, [
    { inst: 'horn', step: 0.25, notes: 'D4 . F#4 . A4 . D5! - - - - - - - . .' },
    { inst: 'horn', step: 0.25, gain: 0.7, notes: '. . . . . . D4+A4 - - - - - - - . .' },
    { inst: 'bells', step: 0.25, gain: 0.8, notes: '. . . . . . D6 . A6 . D6 . . . . .' },
    { inst: 'drums', step: 0.25, notes: 'r . r . r . b+T . k k s . . . . .' },
  ]),
  // Four beats at 140 is 1.71 s: the riders' run, so the climb tops out as the first one reaches the wall (and Stampede: Crash takes over).
  sting('stampede-charge', 'Stampede: Charge!', 'Castles: the riders set off (with the hoofbeats, after the war horn).', 'D Dorian, galloping', 140, 4, [
    { inst: 'shawm', step: 0.25, transpose: -12, notes: 'D5 - - - E5 - - - F5 - - - G5 - A5 -' },
    { inst: 'gurdy', step: 4, gain: 0.8, notes: 'D3+A3' },
    { inst: 'drums', step: 0.25, notes: 'b . k k b . k k b . k k r r r r!' },
  ]),
  sting('stampede-hit', 'Stampede: Crash', 'Castles: the first rider reaches the wall.', 'D major, full band', 120, 4, [
    { inst: 'horn', step: 0.25, notes: 'D3+A3+D4+F#4! - - - - - - - . . . . . . . .' },
    { inst: 'bells', step: 0.25, gain: 0.8, notes: 'D6 . . . A5 . . . D5 . . . . . . .' },
    { inst: 'drums', step: 0.25, notes: 'b+c! . b . b . . . k . . . . . . .' },
  ]),
  sting('shield-up', 'Shield Up', 'Castles: a Team raises its Shield (as it shimmers into place).', 'D major, bells', 120, 4, [
    { inst: 'bells', step: 0.25, notes: 'D5 F#5 A5 D6 - - - - - - - - . . . .' },
    { inst: 'recorder', step: 0.25, gain: 0.7, notes: '. . . . A5 - - - - - - - - - . .' },
    { inst: 'lute', step: 0.25, gain: 0.7, notes: 'D4+F#4+A4 . . . . . . . . . . . . . . .' },
    { inst: 'drums', step: 0.25, gain: 0.7, notes: '. . . . T . . . . . . . . . . .' },
  ]),
  sting('shield-block', 'Shield: Blocked!', 'Castles: an attack bounces off a Shield (on the clang).', 'D, bells and a low horn', 140, 3, [
    { inst: 'bells', step: 0.25, notes: 'D6+A6! . . A5 . . . . . . . .' },
    { inst: 'horn', step: 0.25, gain: 0.8, notes: 'D3 - . A2 - - - . . . . .' },
    { inst: 'drums', step: 0.25, notes: 'c . . k . . . . . . . .' },
  ]),
  sting('destroyed', 'A Castle Falls', 'Castles: a Castle is destroyed and its Team turns Rogue. Kind: a gentle fall in D major, then a cheeky lift, because they play on.', 'D major, gentle', 96, 4, [
    { inst: 'recorder', step: 0.25, notes: 'A5 - - F#5 - - D5 - - - E5 F#5 A5 - - -' },
    { inst: 'lute', step: 0.25, gain: 0.8, notes: 'D4+F#4+A4 . . . . . G3+B3+D4 . . . A3+D4+F#4 . . . . .' },
    { inst: 'viol', step: 0.25, gain: 0.8, notes: 'D3 - - - - - G2 - - - A2 - - - - -' },
    { inst: 'drums', step: 0.25, gain: 0.7, notes: 'k . . . . . . . . . s . t . T .' },
  ]),
  sting('not-twice', 'Not Twice!', 'Castles: the Castle hit last turn can’t be picked again. A light “nuh-uh”.', 'D, woodblocks', 140, 2, [
    { inst: 'bells', step: 0.25, gain: 0.8, notes: 'A5 . F#5 . . . . .' },
    { inst: 'drums', step: 0.25, notes: 'W . W . . . . .' },
  ]),
  sting('last-standing', 'Last Castle Standing', 'Castles: one Castle is left (before Crowned! takes over).', 'D major, horns and drums', 120, 6, [
    { inst: 'horn', step: 0.25, notes: 'A3 . D4 . F#4 . A4 - - - D5! - - - - - - - - - - - . .' },
    { inst: 'horn', step: 0.25, gain: 0.7, notes: 'D3 - - - - - - - - - D3+A3+D4 - - - - - - - - - - - . .' },
    { inst: 'bells', step: 0.25, gain: 0.8, notes: '. . . . . . . . . . D6 . A6 . F#6 . D6 . . . . . . .' },
    { inst: 'drums', step: 0.25, notes: 'b . . . b . . . b b b b b+c! . . . . . . . . . . .' },
  ]),
  // The building intro's last word: at The Trial's tempo, so the question loop it leads into keeps the same pulse.
  sting('build-horn', 'Builders: Horn', 'Castles: the castles are built; the horn calls the first question.', 'D major, horn call', 132, 4, [
    { inst: 'horn', step: 0.25, notes: 'A3 . A3 D4 F#4 - A4 - D5! - - - - - . .' },
    { inst: 'horn', step: 0.25, gain: 0.7, notes: 'D3 - - - - - - - D3+A3+F#4 - - - - - . .' },
    { inst: 'bells', step: 0.25, gain: 0.7, notes: '. . . . . . . . D6 . A5 . D5 . . .' },
    { inst: 'drums', step: 0.25, notes: 'b . . . k . k . b+c! . . . . . . .' },
  ]),
];

export const loops: Track[] = [lobby, question, board, siege, victory];
export const stings: Track[] = [open, correct, wrong, timeup];
export { castleStings };
export const tracks: Track[] = [...loops, ...stings, ...castleStings];
