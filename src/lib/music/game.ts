/**
 * What the music does in a real game. Each Game Mode's session is read into a
 * Cue: the loop for this moment, its intensity, which question is open, which
 * clock is running, and the outcome once an answer is revealed. The Director
 * compares each Cue with the last and plays the loop and the stings. Both are
 * plain functions of the session and the time, so they're unit-tested without
 * any audio.
 */
import type { CastlesSession } from '../game/castles/types';
import type { ClassicSession } from '../game/classic/types';
import type { PerilSession } from '../game/peril/types';
import type { Session } from '../game/types';
import { levelFor } from './schedule';

/** 'stampede': right, and that answer earned a Stampede (Castles). */
export type Outcome = 'right' | 'wrong' | 'none' | 'stampede';

export type Cue = {
  /** The loop for this moment, or null for silence. */
  track: string | null;
  level: number;
  /** The question (or Tile) that's open; a new value means a new one opened. */
  question: string | null;
  /** Whether opening it is announced with Hear Ye! */
  announce: boolean;
  /** The clock running now, and when it runs out. A clock that stops at (or after) its deadline ran out. */
  clock: string | null;
  deadline: number | null;
  /** Set once an answer is on the board. */
  reveal: { key: string; outcome: Outcome } | null;
  /** Wrong tries that don't end the question (a Peril! contender locked out). */
  misses: number;
  /** The Session has ended: the loop plays out once (the final standings) and then fades away. */
  final?: boolean;
  /** An intro with its own sound is playing (the Castles builders): the music is held, and its horn stands in for the next Hear Ye! */
  intro?: boolean;
};

const quiet: Cue = { track: null, level: 0, question: null, announce: false, clock: null, deadline: null, reveal: null, misses: 0 };
/** The final standings, once the teacher ends the Session. */
const ended: Cue = { ...quiet, track: 'victory', final: true };

/** The question loop's level for the time left on a clock (Calm when there's no clock). */
function levelLeft(ms: number | null | undefined): number {
  return ms === null || ms === undefined ? 0 : levelFor(Math.max(0, ms) / 1000);
}

// ── Champion ─────────────────────────────────────────────────────────────

export function championCue(s: Session, now: number): Cue {
  const game = s.game;
  const a = game?.active;
  switch (s.phase) {
    case 'LOBBY':
      return { ...quiet, track: 'lobby' };
    case 'PHASE_A': {
      if (!a) return quiet;
      // Paused, the clock holds still and so does the music.
      const left = s.paused ? a.pausedRemainingMs : a.deadline === null ? null : a.deadline - now;
      const timed = a.deadline !== null || a.pausedRemainingMs !== null;
      return { ...quiet, track: 'question', level: levelLeft(left), question: a.id, announce: true, clock: timed ? `${a.id}:class` : null, deadline: a.deadline };
    }
    // The class is locked in; The One answers with no clock.
    case 'PHASE_A_LOCKED':
    case 'PHASE_B':
      return { ...quiet, track: 'question', question: a?.id ?? null, announce: true };
    // The drumroll before the reveal.
    case 'ONE_LOCKED':
      return { ...quiet, track: 'question', level: 2, question: a?.id ?? null, announce: true };
    case 'REVEAL':
      return { ...quiet, reveal: a && game?.reveal ? { key: a.id, outcome: game.reveal.oneCorrect ? 'right' : 'wrong' } : null };
    case 'RESCUE': {
      const r = game?.rescue;
      if (!r || r.deadline === null) return quiet;
      const key = `rescue:${game!.ordinal}:${r.candidates.join(',')}`;
      return { ...quiet, track: 'question', level: levelLeft(r.deadline - now), question: key, clock: key, deadline: r.deadline };
    }
    case 'LEADERBOARD':
      return { ...quiet, track: 'victory' };
    case 'ENDED':
      return ended;
    default:
      // BETWEEN (the Spotlight picks The One) is quiet.
      return quiet;
  }
}

// ── Classic ──────────────────────────────────────────────────────────────

/** Classic's reveal: Huzzah! when most of those who answered got it right. */
export function classicOutcome(s: ClassicSession): Outcome {
  if (s.noDevices) return 'right';
  const answers = s.answers[s.index] ?? [];
  if (!answers.length) return 'none';
  const right = answers.filter((a) => a.choice === s.questions[s.index]?.correct).length;
  return right * 2 > answers.length ? 'right' : 'wrong';
}

export function classicCue(s: ClassicSession, now: number): Cue {
  const key = `q${s.index}`;
  switch (s.phase) {
    case 'LOBBY':
      return { ...quiet, track: 'lobby' };
    case 'QUESTION':
      return { ...quiet, track: 'question', level: levelLeft(s.deadline === null ? null : s.deadline - now), question: key, announce: true, clock: s.deadline === null ? null : key, deadline: s.deadline };
    case 'REVEAL':
      return { ...quiet, reveal: { key, outcome: classicOutcome(s) } };
    case 'REPORT':
      return { ...quiet, track: 'victory' };
    case 'ENDED':
      return ended;
    default:
      return quiet;
  }
}

// ── Peril! ───────────────────────────────────────────────────────────────

export function perilCue(s: PerilSession, now: number): Cue {
  const open = s.open;
  const key = open ? `${s.boardsPlayed}:${open.column}:${open.row}` : null;
  switch (s.phase) {
    case 'LOBBY':
      return { ...quiet, track: 'lobby' };
    case 'BOARD':
      return { ...quiet, track: 'board' };
    case 'READING':
    case 'BUZZING':
    case 'WAGERING':
    case 'ANSWERING': {
      if (!open) return quiet;
      // With no student devices there's no real clock: Calm throughout. With
      // devices, the buzz window stays Calm and the answer (or Wager) clock ramps up.
      const timed = !s.noDevices && open.deadline !== null;
      const ramps = timed && (s.phase === 'ANSWERING' || s.phase === 'WAGERING');
      return {
        ...quiet,
        track: 'question',
        level: ramps ? levelLeft(open.deadline! - now) : 0,
        question: key,
        announce: true,
        clock: timed ? `${key}:${s.phase}:${open.lockedOut.length}` : null,
        deadline: timed ? open.deadline : null,
        misses: open.lockedOut.length,
      };
    }
    case 'REVEAL': {
      const r = open?.result;
      return { ...quiet, question: null, reveal: key && r ? { key, outcome: r.contender === null ? 'none' : r.correct ? 'right' : 'wrong' } : null, misses: open?.lockedOut.length ?? 0 };
    }
    case 'FINAL':
      return { ...quiet, track: 'victory' };
    case 'ENDED':
      return ended;
    default:
      return quiet;
  }
}

// ── Castles ──────────────────────────────────────────────────────────────

/**
 * Castles: silence while the castles are built (they have their own
 * construction sound, and its horn opens the first question), then The Trial while a Team answers (a Steal keeps the same question,
 * with Alas for the miss), Huzzah! and Siege Engines while the Team chooses
 * and its attack lands, Alas when nobody got it.
 */
export function castlesCue(s: CastlesSession, now: number): Cue {
  const open = s.open;
  const key = open ? `${s.deckPos}:${open.index}` : null;
  switch (s.phase) {
    case 'LOBBY':
      return { ...quiet, track: 'lobby' };
    case 'BUILDING':
      // The castles go up to their own construction sound (castles/sound.ts holds the music), and its horn opens the first question.
      return { ...quiet, intro: true };
    case 'ANSWERING': {
      if (!open) return quiet;
      const timed = !s.noDevices && open.deadline !== null;
      return {
        ...quiet,
        track: 'question',
        level: timed ? levelLeft(open.deadline! - now) : 0,
        question: key,
        announce: true,
        clock: timed ? `${key}:${open.answeringTeamId}` : null,
        deadline: timed ? open.deadline : null,
        misses: open.steal ? 1 : 0,
      };
    }
    case 'CHOOSING': {
      // Three in a row: the Team's streak starts again with a Stampede saved.
      const team = s.teams.find((t) => t.id === open?.earned?.teamId);
      const stampede = !!team && team.destroyedOrder === null && team.streak === 0 && team.stampedes > 0;
      return { ...quiet, track: 'siege', reveal: key ? { key, outcome: stampede ? 'stampede' : 'right' } : null };
    }
    case 'RESULT': {
      const r = open?.result;
      if (!key || !r) return quiet;
      // Nobody got it: no attack, so no siege.
      if (r.teamId === null) return { ...quiet, reveal: { key, outcome: 'wrong' } };
      return { ...quiet, track: 'siege', reveal: { key, outcome: 'right' } };
    }
    case 'FINAL':
      return { ...quiet, track: 'victory' };
    case 'ENDED':
      return ended;
    default:
      return quiet;
  }
}

// ── The Director ─────────────────────────────────────────────────────────

/** The part of the player the Director uses (music in player.ts, or a fake in tests). */
export interface Band {
  play(id: string, level: number): void;
  stop(seconds?: number): void;
  sting(id: string): void;
  readonly playing: string | null;
}

/** A clock that stops within this long of its deadline ran out (the game's own tick is 200 ms). */
const ranOutSlack = 400;
const revealSting = { right: 'correct', wrong: 'wrong', stampede: 'stampede-earned', none: '' } as const;

/** After Time's Up!, the reveal's sting waits for it to finish. */
export const afterTimeUpMs = 1500;
/** Once the Session ends, Crowned! plays its fanfare and one pass, then fades. */
export const finalMs = 20_000;

export class Director {
  #last: Cue | null = null;
  #timers = new Set<ReturnType<typeof setTimeout>>();
  #finished = false;

  constructor(
    private band: Band,
    // Wrapped: browsers refuse setTimeout called as a method of something else.
    private later: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = (fn, ms) => setTimeout(fn, ms),
  ) {}

  /** Moves the music to this moment. The first call after a (re)load only sets the loop: no stings. */
  update(cue: Cue, now: number) {
    const last = this.#last;
    this.#last = cue;
    if (cue.final) {
      // Ended: keep (or start) the final standings' music, then let it fade, once.
      if (this.#finished) return;
      this.#finished = true;
      if (cue.track && last) this.band.play(cue.track, 0);
      this.#after(() => this.band.stop(2.5), finalMs);
      return;
    }
    this.#finished = false;
    if (cue.track) this.band.play(cue.track, cue.level);
    else if (this.band.playing) this.band.stop(cue.reveal ? 0.3 : 1.2);
    if (!last) return;

    const stings: string[] = [];
    const ranOut = !!last.clock && cue.clock !== last.clock && last.deadline !== null && now >= last.deadline - ranOutSlack;
    if (ranOut) stings.push('timeup');
    if (cue.question && cue.question !== last.question && cue.announce && !last.intro) stings.push('open');
    const revealed = cue.reveal && cue.reveal.key !== last.reveal?.key;
    if (revealed && cue.reveal!.outcome !== 'none') stings.push(revealSting[cue.reveal!.outcome]);
    else if (!cue.reveal && cue.question && cue.question === last.question && cue.misses > last.misses) stings.push('wrong');

    let wait = 0;
    for (const id of stings) {
      if (wait) this.#after(() => this.band.sting(id), wait);
      else this.band.sting(id);
      if (id === 'timeup') wait = afterTimeUpMs;
    }
  }

  #after(fn: () => void, ms: number) {
    const timer = this.later(() => {
      this.#timers.delete(timer);
      fn();
    }, ms);
    this.#timers.add(timer);
  }

  /** Silence, and forget the moment (the Session ended, or the teacher left). */
  reset(seconds = 0.6) {
    for (const t of this.#timers) clearTimeout(t);
    this.#timers.clear();
    this.#last = null;
    this.#finished = false;
    this.band.stop(seconds);
  }
}

export const silence = quiet;
