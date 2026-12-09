import { describe, expect, test } from 'bun:test';
import type { CastlesSession } from '../game/castles/types';
import type { ClassicSession } from '../game/classic/types';
import type { PerilSession } from '../game/peril/types';
import type { Session } from '../game/types';
import { afterTimeUpMs, castlesCue, championCue, finalMs, classicCue, classicOutcome, Director, perilCue, type Band, type Cue } from './game';

/** Records what the Director asks for. */
function fakeBand() {
  const calls: string[] = [];
  const pending: { fn: () => void; ms: number }[] = [];
  let playing: string | null = null;
  const band: Band = {
    play(id, level) {
      if (playing !== id) calls.push(`play ${id} ${level}`);
      else calls.push(`level ${level}`);
      playing = id;
    },
    stop() {
      calls.push('stop');
      playing = null;
    },
    sting(id) {
      calls.push(`sting ${id}`);
    },
    get playing() {
      return playing;
    },
  };
  const later = (fn: () => void, ms: number) => {
    pending.push({ fn, ms });
    return 0 as unknown as ReturnType<typeof setTimeout>;
  };
  const flush = () => pending.splice(0).forEach((p) => p.fn());
  return { band, calls, later, pending, flush };
}

const classic = (patch: Partial<ClassicSession>): ClassicSession =>
  ({
    mode: 'classic',
    noDevices: false,
    phase: 'LOBBY',
    index: 0,
    questions: [{ correct: 1 }, { correct: 0 }],
    answers: [],
    deadline: null,
    ...patch,
  }) as unknown as ClassicSession;

describe('Classic', () => {
  test('the question loop ramps up from the deadline', () => {
    const now = 1_000_000;
    const at = (left: number) => classicCue(classic({ phase: 'QUESTION', deadline: now + left * 1000 }), now);
    expect([at(25), at(10), at(7), at(5), at(1)].map((c) => c.level)).toEqual([0, 1, 1, 2, 2]);
    expect(at(25).track).toBe('question');
    // +30 drops it back down.
    expect(at(4 + 30).level).toBe(0);
  });

  test('the reveal: Huzzah! when most who answered were right', () => {
    const answers = (choices: number[]) => [choices.map((choice, i) => ({ playerId: `p${i}`, choice, ms: 100 }))];
    expect(classicOutcome(classic({ phase: 'REVEAL', answers: answers([1, 1, 0]) }))).toBe('right');
    expect(classicOutcome(classic({ phase: 'REVEAL', answers: answers([1, 0]) }))).toBe('wrong');
    expect(classicOutcome(classic({ phase: 'REVEAL', answers: [[]] }))).toBe('none');
    expect(classicOutcome(classic({ phase: 'REVEAL', noDevices: true }))).toBe('right');
  });

  test('a game: lobby, Hear Ye!, ramp, Time’s Up! then Huzzah!, Crowned!, silence', () => {
    const { band, calls, later, pending, flush } = fakeBand();
    const d = new Director(band, later);
    let now = 0;
    const deadline = 20_000;
    d.update(classicCue(classic({ phase: 'LOBBY' }), now), now);
    d.update(classicCue(classic({ phase: 'QUESTION', deadline }), now), now);
    now = 12_000;
    d.update(classicCue(classic({ phase: 'QUESTION', deadline }), now), now);
    now = 16_000;
    d.update(classicCue(classic({ phase: 'QUESTION', deadline }), now), now);
    now = 20_100;
    const answers = [[{ playerId: 'a', choice: 1, ms: 1 }]];
    d.update(classicCue(classic({ phase: 'REVEAL', answers }), now), now);
    expect(pending.map((p) => p.ms)).toEqual([afterTimeUpMs]);
    flush();
    d.update(classicCue(classic({ phase: 'REPORT', answers }), now), now);
    d.update(classicCue(classic({ phase: 'ENDED', answers }), now), now);
    expect(pending.map((p) => p.ms)).toEqual([finalMs]);
    d.update(classicCue(classic({ phase: 'ENDED', answers }), now + 250), now + 250);
    flush();
    d.update(classicCue(classic({ phase: 'ENDED', answers }), now + 25_000), now + 25_000);
    expect(calls).toEqual(['play lobby 0', 'play question 0', 'sting open', 'level 1', 'level 2', 'stop', 'sting timeup', 'sting correct', 'play victory 0', 'level 0', 'stop']);
  });

  test('everyone answering early: no Time’s Up!', () => {
    const { band, calls, later } = fakeBand();
    const d = new Director(band, later);
    d.update(classicCue(classic({ phase: 'QUESTION', deadline: 20_000 }), 0), 0);
    d.update(classicCue(classic({ phase: 'REVEAL', answers: [[{ playerId: 'a', choice: 0, ms: 1 }]] }), 5_000), 5_000);
    expect(calls).toEqual(['play question 0', 'stop', 'sting wrong']);
  });

  test('a reload mid-game plays the loop but no stings', () => {
    const { band, calls, later } = fakeBand();
    new Director(band, later).update(classicCue(classic({ phase: 'REVEAL' }), 0), 0);
    expect(calls).toEqual([]);
  });
});

const champion = (patch: Partial<Session>, active: Record<string, unknown> = {}, game: Record<string, unknown> = {}): Session =>
  ({
    phase: 'LOBBY',
    paused: false,
    game: { ordinal: 1, reveal: null, rescue: null, active: { id: 'a1', deadline: null, pausedRemainingMs: null, ...active }, ...game },
    ...patch,
  }) as unknown as Session;

describe('Champion', () => {
  test('pausing holds the level where it was', () => {
    const c = championCue(champion({ phase: 'PHASE_A', paused: true }, { deadline: null, pausedRemainingMs: 8000 }), 0);
    expect(c.level).toBe(1);
    expect(c.clock).toBe('a1:class');
  });

  test('the class runs out of time, The One answers, the drumroll, then the reveal', () => {
    const { band, calls, later, flush } = fakeBand();
    const d = new Director(band, later);
    const steps: [Session, number][] = [
      [champion({ phase: 'BETWEEN' }), 0],
      [champion({ phase: 'PHASE_A' }, { deadline: 30_000 }), 0],
      [champion({ phase: 'PHASE_A' }, { deadline: 30_000 }), 26_000],
      [champion({ phase: 'PHASE_A_LOCKED' }), 30_050],
      [champion({ phase: 'PHASE_B' }), 32_000],
      [champion({ phase: 'ONE_LOCKED' }), 40_000],
      [champion({ phase: 'REVEAL' }, {}, { reveal: { oneCorrect: false } }), 42_600],
    ];
    for (const [s, now] of steps) d.update(championCue(s, now), now);
    flush();
    expect(calls).toEqual(['play question 0', 'sting open', 'level 2', 'level 0', 'sting timeup', 'level 0', 'level 2', 'stop', 'sting wrong']);
  });
});

const peril = (patch: Partial<PerilSession>, open: Record<string, unknown> | null = null): PerilSession =>
  ({
    phase: 'BOARD',
    noDevices: false,
    boardsPlayed: 0,
    open: open ? { column: 1, row: 2, lockedOut: [], deadline: null, result: null, ...open } : null,
    ...patch,
  }) as unknown as PerilSession;

describe('Peril!', () => {
  test('board, a Tile opens, a wrong try, the right answer, back to the board', () => {
    const { band, calls, later } = fakeBand();
    const d = new Director(band, later);
    const steps: [PerilSession, number][] = [
      [peril({ phase: 'BOARD' }), 0],
      [peril({ phase: 'READING' }, {}), 0],
      [peril({ phase: 'BUZZING' }, { deadline: 8_000 }), 1_000],
      [peril({ phase: 'ANSWERING' }, { deadline: 12_000 }), 2_000],
      [peril({ phase: 'ANSWERING' }, { deadline: 12_000 }), 8_000],
      [peril({ phase: 'BUZZING' }, { deadline: 14_000, lockedOut: ['t1'] }), 9_000],
      [peril({ phase: 'ANSWERING' }, { deadline: 20_000, lockedOut: ['t1'] }), 10_000],
      [peril({ phase: 'REVEAL' }, { lockedOut: ['t1'], result: { contender: 't2', correct: true } }), 11_000],
      [peril({ phase: 'BOARD' }), 15_000],
    ];
    for (const [s, now] of steps) d.update(perilCue(s, now), now);
    expect(calls).toEqual(['play board 0', 'play question 0', 'sting open', 'level 0', 'level 1', 'level 2', 'level 0', 'sting wrong', 'level 1', 'stop', 'sting correct', 'play board 0']);
  });

  test('nobody buzzes: Time’s Up!, no Alas', () => {
    const { band, calls, later, flush } = fakeBand();
    const d = new Director(band, later);
    d.update(perilCue(peril({ phase: 'BUZZING' }, { deadline: 8_000 }), 1_000), 1_000);
    d.update(perilCue(peril({ phase: 'REVEAL' }, { result: { contender: null, correct: false } }), 8_100), 8_100);
    flush();
    expect(calls).toEqual(['play question 0', 'stop', 'sting timeup']);
  });

  test('with no student devices: Calm only, no clock', () => {
    const c: Cue = perilCue(peril({ phase: 'ANSWERING', noDevices: true }, { deadline: 3_000 }), 1_000);
    expect(c.level).toBe(0);
    expect(c.clock).toBeNull();
  });
});

const castles = (patch: Partial<CastlesSession>, open: Record<string, unknown> | null = null): CastlesSession =>
  ({
    phase: 'LOBBY',
    noDevices: false,
    deckPos: 1,
    teams: [],
    open: open ? { index: 3, answeringTeamId: 't1', steal: false, deadline: null, result: null, ...open } : null,
    ...patch,
  }) as unknown as CastlesSession;

describe('Castles', () => {
  test('a miss and a Steal, the attack, then nobody gets the next one', () => {
    const { band, calls, later, flush } = fakeBand();
    const d = new Director(band, later);
    const steps: [CastlesSession, number][] = [
      [castles({ phase: 'LOBBY' }), 0],
      [castles({ phase: 'ANSWERING' }, { deadline: 30_000 }), 0],
      [castles({ phase: 'ANSWERING' }, { deadline: 30_000 }), 22_000],
      // t1 answers wrong at 8 s left: the Steal goes to t2, same question, a new clock.
      [castles({ phase: 'ANSWERING' }, { steal: true, answeringTeamId: 't2', deadline: 52_000 }), 22_500],
      [castles({ phase: 'CHOOSING' }, { steal: true }), 30_000],
      [castles({ phase: 'RESULT' }, { steal: true, result: { teamId: 't2' } }), 40_000],
      [castles({ phase: 'ANSWERING', deckPos: 2 }, { index: 4, deadline: 70_000 }), 41_000],
      [castles({ phase: 'RESULT', deckPos: 2 }, { index: 4, steal: true, result: { teamId: null } }), 70_100],
    ];
    for (const [s, now] of steps) d.update(castlesCue(s, now), now);
    flush();
    expect(calls).toEqual([
      'play lobby 0',
      'play question 0',
      'sting open',
      'level 1',
      'level 0',
      'sting wrong',
      'play siege 0',
      'sting correct',
      'level 0',
      'play question 0',
      'sting open',
      'stop',
      'sting timeup',
      'sting wrong',
    ]);
  });

  test('a right answer that earns a Stampede gets its own fanfare instead of Huzzah!', () => {
    const { band, calls } = fakeBand();
    const d = new Director(band);
    const earned = { earned: { teamId: 't1', bricks: 2, weapon: 'cannon' } };
    const team = (streak: number, stampedes: number) => [{ id: 't1', streak, stampedes, destroyedOrder: null }] as unknown as CastlesSession['teams'];
    d.update(castlesCue(castles({ phase: 'ANSWERING', teams: team(2, 0) }, { deadline: 30_000 }), 0), 0);
    d.update(castlesCue(castles({ phase: 'CHOOSING', teams: team(0, 1) }, earned), 5_000), 5_000);
    d.update(castlesCue(castles({ phase: 'ANSWERING', deckPos: 2, teams: team(0, 1) }, { index: 4, deadline: 60_000 }), 20_000), 20_000);
    // A saved Stampede from before isn't a new one.
    d.update(castlesCue(castles({ phase: 'CHOOSING', deckPos: 2, teams: team(1, 1) }, { index: 4, ...earned }), 25_000), 25_000);
    expect(calls.filter((c) => c.startsWith('sting'))).toEqual(['sting stampede-earned', 'sting open', 'sting correct']);
  });

  test('the building intro: silence, then the horn opens the first question (no Hear Ye!)', () => {
    const { band, calls } = fakeBand();
    const d = new Director(band);
    d.update(castlesCue(castles({ phase: 'LOBBY' }), 0), 0);
    d.update(castlesCue(castles({ phase: 'BUILDING' }), 1_000), 1_000);
    d.update(castlesCue(castles({ phase: 'ANSWERING', deckPos: 0 }, { deadline: 66_000 }), 6_000), 6_000);
    d.update(castlesCue(castles({ phase: 'ANSWERING', deckPos: 1 }, { index: 4, deadline: 99_000 }), 30_000), 30_000);
    expect(calls).toEqual(['play lobby 0', 'stop', 'play question 0', 'level 0', 'sting open']);
  });
});
