import { describe, expect, test } from 'bun:test';
import { midi, parse } from './notation';
import { compile, eventsBetween, levelAt, levelFor, plays, secondsPerBeat, switchBeat, totalBeats, type Track } from './schedule';
import { castleStings, loops, stings, tracks } from './score';

describe('notation', () => {
  test('notes, chords, holds, rests and accents', () => {
    expect(midi('A4')).toBe(69);
    expect(midi('C4')).toBe(60);
    expect(midi('F#3')).toBe(54);
    expect(midi('Bb2')).toBe(46);
    const { events, steps } = parse('D4 - . D4+A4! | K+t? . . .', 0.5, 4);
    expect(steps).toBe(8);
    expect(events).toEqual([
      { beat: 0, length: 1, pitches: [62], drums: [], velocity: 0.8 },
      { beat: 1.5, length: 0.5, pitches: [62, 69], drums: [], velocity: 1 },
      { beat: 2, length: 0.5, pitches: [], drums: ['K', 't'], velocity: 0.5 },
    ]);
  });

  test('a bar of the wrong length is caught', () => {
    expect(() => parse('D4 D4 D4 | D4 D4 D4 D4', 1, 4)).toThrow(/bar 1 has 3 steps/);
    expect(() => parse('- D4', 1)).toThrow(/hold/);
    expect(() => parse('H4', 1)).toThrow(/not a note/);
  });
});

describe('the score', () => {
  test.each(tracks.map((t) => [t.id, t] as const))('%s compiles: every bar and part fits', (_, track) => {
    const c = compile(track);
    expect(c.body.events.length).toBeGreaterThan(0);
    for (const e of [...(c.intro?.events ?? []), ...c.body.events]) {
      expect(e.beat).toBeGreaterThanOrEqual(0);
      for (const p of e.pitches) expect(p).toBeGreaterThan(30);
    }
  });

  test('loops are short and catchy (8–20 s), stings are short (under 2.5 s)', () => {
    for (const t of loops) {
      const seconds = compile(t).body.beats * secondsPerBeat(t);
      expect(seconds).toBeGreaterThan(8);
      expect(seconds).toBeLessThan(20);
    }
    for (const t of stings) expect(totalBeats(compile(t)) * secondsPerBeat(t)).toBeLessThan(2.5);
  });

  test('Castles stings are 0.5–3.2 s, in D, and start on their hit', () => {
    for (const t of castleStings) {
      const c = compile(t);
      const seconds = totalBeats(c) * secondsPerBeat(t);
      expect(seconds).toBeGreaterThanOrEqual(0.5);
      expect(seconds).toBeLessThanOrEqual(3.2);
      expect(t.key).toMatch(/^D/);
      // Something sounds on beat 0: the hit lands the moment it's fired.
      expect(c.body.events[0].beat).toBe(0);
    }
  });

  test('every part plays at some level the track has', () => {
    for (const t of loops) {
      const count = t.levels?.length ?? 1;
      for (const e of compile(t).body.events) if (e.levels) expect(e.levels.some((l) => l < count)).toBe(true);
    }
  });

  test('the question loop gets busier at every level', () => {
    const c = compile(tracks.find((t) => t.id === 'question')!);
    const count = (level: number) => c.body.events.filter((e) => plays(e, level)).length;
    expect(count(1)).toBeGreaterThan(count(0));
    expect(count(2)).toBeGreaterThan(count(1));
  });
});

describe('scheduling', () => {
  const tiny: Track = {
    id: 'tiny',
    title: 'Tiny',
    kind: 'loop',
    use: '',
    key: '',
    bpm: 120,
    beatsPerBar: 2,
    intro: { bars: 1, parts: [{ inst: 'horn', step: 1, notes: 'D4 A4' }] },
    body: { bars: 1, parts: [{ inst: 'lute', step: 0.5, notes: 'D4 E4 F4 G4' }] },
  };

  test('the loop repeats exactly: no gap, no doubled note at the seam', () => {
    const c = compile(tiny);
    const beats = eventsBetween(c, 0, 8).map((e) => e.at);
    expect(beats).toEqual([0, 1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5]);
  });

  test('windows that split anywhere add up to the whole, for every loop', () => {
    for (const t of loops) {
      const c = compile(t);
      const span = totalBeats(c) + c.body.beats * 2;
      const whole = eventsBetween(c, 0, span).map((e) => e.at);
      // Ragged windows, as a timer that fires late would make.
      const pieces: number[] = [];
      let from = 0;
      for (let i = 0; from < span; i++) {
        const to = Math.min(span, from + 0.37 + (i % 5) * 0.21);
        pieces.push(...eventsBetween(c, from, to).map((e) => e.at));
        from = to;
      }
      expect(pieces).toEqual(whole);
      // Two passes of the body are identical, beat for beat.
      const intro = c.intro?.beats ?? 0;
      const pass = (k: number) => eventsBetween(c, intro + k * c.body.beats, intro + (k + 1) * c.body.beats).map((e) => Math.round((e.at - k * c.body.beats) * 1e6) / 1e6);
      expect(pass(1)).toEqual(pass(0));
    }
  });

  test('stings play once', () => {
    const c = compile(stings[0]);
    expect(eventsBetween(c, 0, 1000).length).toBe(c.body.events.length);
  });

  test('a level change lands on the next whole beat not yet scheduled', () => {
    expect(switchBeat(12)).toBe(12);
    expect(switchBeat(12.0000001)).toBe(12);
    expect(switchBeat(12.3)).toBe(13);
    const changes = [
      { beat: 0, level: 0 },
      { beat: 13, level: 1 },
      { beat: 20, level: 2 },
    ];
    expect(levelAt(changes, 12.99)).toBe(0);
    expect(levelAt(changes, 13)).toBe(1);
    expect(levelAt(changes, 25)).toBe(2);
  });

  test('time left picks the level', () => {
    expect([30, 10.5, 10, 6, 5, 0.2].map(levelFor)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});
