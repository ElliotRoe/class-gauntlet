import { COUNTDOWN_MS, MAX_PLAYERS, nicknameProblem, normalizeNickname, randomId, type Clock, type Result } from '../engine';
import { withShuffledChoices } from '../choices';
import { cleanTyped, groupTyped, isRight, isTyped, missesToReview, typedKey, answerText } from '../answers';
import type { Question } from '../types';
import {
  DEFAULT_CLASSIC_SETTINGS,
  type ClassicPlayer,
  type ClassicReport,
  type ClassicSession,
  type ClassicSettings,
} from './types';

/**
 * The rules of Classic, run by the teacher's tab. Every command checks it is
 * allowed right now, changes the session in place, and returns ok or a
 * message a person can read.
 *
 *   LOBBY ─start→ QUESTION ─everyone in or time's up→ REVEAL ─next→ QUESTION … ─next after the last→ REPORT
 *
 * Each question opens behind a Countdown; its clock starts when that ends.
 * When a typed Short Answer missed, the answers go to CHECKING first, where the
 * teacher accepts the misses that should count, then on to REVEAL.
 *
 * With no student devices nobody joins: the class answers on paper or by hand, and
 * only the teacher's lock shows the answer (the timer is a guide).
 */

const ok: Result = { ok: true };
const no = (message: string): Result => ({ ok: false, message });
const systemClock: Clock = { now: () => Date.now(), random: () => Math.random() };

export function createClassicSession(input: {
  code: string;
  title: string;
  questions: Question[];
  settings?: Partial<ClassicSettings>;
  noDevices?: boolean;
  clock?: Clock;
}): ClassicSession {
  const clock = input.clock ?? systemClock;
  const settings = { ...DEFAULT_CLASSIC_SETTINGS, ...input.settings };
  // Shuffled when the game starts, so the rule can still change in the lobby.
  const questions = input.questions.map((q) => ({ ...q, choices: [...q.choices] }));
  return {
    mode: 'classic',
    version: 1,
    code: input.code,
    createdAt: clock.now(),
    ...(input.noDevices ? { noDevices: true } : {}),
    title: input.title,
    settings,
    questions,
    players: [],
    phase: 'LOBBY',
    index: 0,
    answers: [],
    openedAt: null,
    deadline: null,
    seq: 0,
  };
}

export class ClassicEngine {
  session: ClassicSession;
  readonly clock: Clock;
  readonly kicked = new Set<string>();

  constructor(session: ClassicSession, clock: Clock = systemClock) {
    this.session = session;
    this.clock = clock;
    for (const player of session.players) player.connected = false;
  }

  private changed(): Result {
    this.session.seq++;
    return ok;
  }

  player(id: string): ClassicPlayer | undefined {
    return this.session.players.find((p) => p.id === id);
  }

  get question(): Question | undefined {
    return this.session.questions[this.session.index];
  }

  // ── Joining ────────────────────────────────────────────────────────────

  join(input: {
    playerId?: string;
    secret?: string;
    nickname: string;
  }): { ok: true; player: ClassicPlayer; rejoined: boolean } | { ok: false; message: string } {
    const s = this.session;
    if (input.playerId && this.kicked.has(input.playerId)) return { ok: false, message: 'Your teacher removed you from this game.' };
    const existing = input.playerId ? this.player(input.playerId) : undefined;
    if (existing) {
      if (existing.secret !== input.secret) return { ok: false, message: 'That seat belongs to another device.' };
      existing.connected = true;
      this.changed();
      return { ok: true, player: existing, rejoined: true };
    }
    if (s.phase === 'ENDED') return { ok: false, message: 'This game has ended.' };
    if (s.players.length >= MAX_PLAYERS) return { ok: false, message: `This game is full (${MAX_PLAYERS} players).` };
    const nickname = normalizeNickname(input.nickname);
    const problem = nicknameProblem(
      nickname,
      s.players.map((p) => p.nickname),
    );
    if (problem) return { ok: false, message: problem };
    const player: ClassicPlayer = {
      id: randomId(this.clock.random),
      secret: randomId(this.clock.random),
      nickname,
      points: 0,
      joinedAt: this.clock.now(),
      connected: true,
    };
    s.players.push(player);
    this.changed();
    return { ok: true, player, rejoined: false };
  }

  setConnected(playerId: string, connected: boolean): void {
    const player = this.player(playerId);
    if (!player || player.connected === connected) return;
    player.connected = connected;
    this.changed();
  }

  kick(playerId: string): Result {
    const s = this.session;
    if (!this.player(playerId)) return no('That student has already left.');
    s.players = s.players.filter((p) => p.id !== playerId);
    this.kicked.add(playerId);
    if (s.phase === 'QUESTION') this.closeIfAllIn();
    return this.changed();
  }

  /**
   * The rules can change at any time. A new timer starts with the next
   * question, and shuffling only reorders the questions before the first one.
   */
  updateSettings(settings: Partial<ClassicSettings>): Result {
    const next = { ...this.session.settings, ...settings };
    if (!Number.isInteger(next.timerSeconds) || next.timerSeconds < 5 || next.timerSeconds > 600)
      return no('Timer must be 5 to 600 seconds.');
    this.session.settings = next;
    return this.changed();
  }

  // ── Questions ──────────────────────────────────────────────────────────

  start(): Result {
    const s = this.session;
    if (s.phase !== 'LOBBY') return no('The game has already started.');
    if (!s.questions.length) return no('There are no questions.');
    if (!s.players.length && !s.noDevices) return no('Wait for a student to join.');
    if (s.settings.shuffleQuestions) {
      const q = s.questions;
      for (let i = q.length - 1; i > 0; i--) {
        const j = Math.floor(this.clock.random() * (i + 1));
        [q[i], q[j]] = [q[j], q[i]];
      }
    }
    return this.open(0);
  }

  private open(index: number): Result {
    const s = this.session;
    s.index = index;
    s.answers[index] = [];
    // The session holds its own copy of each question, so the shuffled choices are what the views and the Report read.
    if (s.settings.shuffleAnswers && !isTyped(s.questions[index])) s.questions[index] = withShuffledChoices(s.questions[index], this.clock.random);
    (s.acceptedTyped ??= [])[index] = [];
    s.phase = 'QUESTION';
    s.countdownUntil = this.clock.now() + COUNTDOWN_MS;
    this.startClock(s.countdownUntil);
    return this.changed();
  }

  /** The question's clock starts once the Countdown ends. */
  private startClock(at: number) {
    const s = this.session;
    s.openedAt = at;
    s.deadline = s.settings.noTimeLimit ? null : at + s.settings.timerSeconds * 1000;
    s.limitMs = s.settings.noTimeLimit ? null : s.settings.timerSeconds * 1000;
  }

  /** Whether the Countdown before the open question is still running. */
  get counting(): boolean {
    const s = this.session;
    return s.phase === 'QUESTION' && s.countdownUntil != null && this.clock.now() < s.countdownUntil;
  }

  /** Skips the rest of the Countdown: the question shows now. */
  skipCountdown(): Result {
    const s = this.session;
    if (s.phase !== 'QUESTION' || s.countdownUntil == null) return no('No Countdown is running.');
    s.countdownUntil = null;
    this.startClock(this.clock.now());
    return this.changed();
  }

  /**
   * A student's answer: a choice for Multiple Choice, typed words for a Short
   * Answer or Number Answer. They may change it until the answers lock.
   */
  answer(playerId: string, choice: number, typed?: string): Result {
    const s = this.session;
    const question = this.question;
    if (s.phase !== 'QUESTION' || !question || this.counting) return no('Wait for the next question.');
    if (!this.player(playerId)) return no('Join the game first.');
    const answers = s.answers[s.index];
    let text: string | undefined;
    if (isTyped(question)) {
      text = cleanTyped(typed);
      if (!text) return no('Type an answer.');
      if (question.kind === 'number' && typedKey(question, text) === null) return no('That isn’t a number.');
      choice = -1;
    } else if (!Number.isInteger(choice) || choice < 0 || choice >= question.choices.length) return no('Pick one of the answers.');
    const ms = this.clock.now() - (s.openedAt ?? this.clock.now());
    const index = answers.findIndex((a) => a.playerId === playerId);
    if (index >= 0) answers.splice(index, 1);
    answers.push({ playerId, choice, ms, ...(text !== undefined ? { text } : {}) });
    this.closeIfAllIn();
    return this.changed();
  }

  /**
   * With scoring on, a right answer earns 1000 at once, falling to 500 as time
   * runs out; with no time limit there's no clock to race, so every right
   * answer earns 1000. Scored once the answers are judged, since an answer can
   * change until then and the teacher may accept a typed one.
   */
  private score() {
    const s = this.session;
    const question = this.question;
    if (!s.settings.scoring || !question) return;
    const accepted = s.acceptedTyped?.[s.index] ?? [];
    // This question's own time (with any time added), in case the timer changed while it was open.
    const limit = s.limitMs ?? null;
    for (const a of s.answers[s.index] ?? []) {
      if (!isRight(question, a, accepted)) continue;
      const player = this.player(a.playerId);
      if (player) player.points += limit ? Math.round(1000 - 500 * Math.min(1, a.ms / limit)) : 1000;
    }
  }

  /** The answers lock once everyone still connected has answered. */
  private closeIfAllIn() {
    const s = this.session;
    const answered = new Set(s.answers[s.index].map((a) => a.playerId));
    if (s.players.filter((p) => p.connected).every((p) => answered.has(p.id))) this.reveal();
  }

  /** Adds time to the open question's clock; the rule stays as it is. */
  extendTime(seconds: number): Result {
    const s = this.session;
    if (!Number.isFinite(seconds) || seconds <= 0) return no('Add some seconds.');
    if (s.phase !== 'QUESTION' || s.deadline === null) return no('No clock is running.');
    if (this.counting) return no('The question hasn’t opened yet.');
    const later = Math.max(s.deadline, this.clock.now()) + seconds * 1000;
    if (s.limitMs != null) s.limitMs += later - s.deadline;
    s.deadline = later;
    return this.changed();
  }

  /** Locks the answers early, from the teacher's screen. */
  lock(): Result {
    if (this.session.phase !== 'QUESTION') return no('No question is open.');
    this.reveal();
    return this.changed();
  }

  /** The answers lock: the typed Short Answers that missed go to the teacher first, if there are any. */
  private reveal() {
    const s = this.session;
    const question = this.question;
    s.deadline = null;
    s.countdownUntil = null;
    if (question && !s.noDevices && this.misses().length) {
      s.phase = 'CHECKING';
      return;
    }
    this.score();
    s.phase = 'REVEAL';
  }

  /** The typed Short Answers on the open question that didn't match, grouped with counts. */
  misses() {
    const s = this.session;
    const question = this.question;
    if (!question) return [];
    return missesToReview(question, (s.answers[s.index] ?? []).map((a) => ({ text: a.text, at: a.ms })));
  }

  /** The teacher has looked at the misses: the ones they accept (by key) count as right, and the answer shows. */
  review(accept: string[]): Result {
    const s = this.session;
    if (s.phase !== 'CHECKING') return no('There are no answers to check.');
    const keys = new Set(this.misses().map((m) => m.key));
    (s.acceptedTyped ??= [])[s.index] = accept.filter((key) => keys.has(key));
    this.score();
    s.phase = 'REVEAL';
    return this.changed();
  }

  tick(): boolean {
    const s = this.session;
    if (s.phase === 'QUESTION' && s.countdownUntil != null && this.clock.now() >= s.countdownUntil) {
      s.countdownUntil = null;
      this.changed();
      return true;
    }
    if (s.noDevices || s.phase !== 'QUESTION' || s.deadline === null || this.clock.now() < s.deadline) return false;
    this.reveal();
    this.changed();
    return true;
  }

  next(): Result {
    const s = this.session;
    if (s.phase === 'QUESTION' && this.counting) return this.skipCountdown();
    if (s.phase !== 'REVEAL') return no('Show the answer first.');
    if (s.index + 1 < s.questions.length) return this.open(s.index + 1);
    s.phase = 'REPORT';
    return this.changed();
  }

  endSession(): Result {
    this.session.phase = 'ENDED';
    this.session.deadline = null;
    return this.changed();
  }

  /** How the class did on each question asked, and how each student did. */
  report(): ClassicReport {
    return reportOf(this.session);
  }
}

/** How the class did on each question asked, and how each student did. */
export function reportOf(s: ClassicSession): ClassicReport {
  const asked = s.answers.map((answers, i) => ({ answers, question: s.questions[i], accepted: s.acceptedTyped?.[i] ?? [] }));
  return {
    questions: asked.map(({ answers, question, accepted }) => ({
      prompt: question.prompt,
      correct: answers.filter((a) => isRight(question, a, accepted)).length,
      answered: answers.length,
      counts: question.choices.map((_, c) => answers.filter((a) => a.choice === c).length),
      ...(question.kind
        ? {
            kind: question.kind,
            answer: answerText(question),
            typed: groupTyped(question, answers.map((a) => ({ text: a.text, at: a.ms })), accepted).map((g) => ({
              text: g.text,
              count: g.count,
              right: g.right,
              accepted: accepted.includes(g.key),
            })),
          }
        : {}),
    })),
    students: s.players
      .map((p) => {
        const mine = asked.flatMap(({ answers, question, accepted }) =>
          answers.filter((a) => a.playerId === p.id).map((a) => isRight(question, a, accepted)),
        );
        return { nickname: p.nickname, correct: mine.filter(Boolean).length, answered: mine.length, points: p.points };
      })
      .sort((a, b) => b.points - a.points || b.correct - a.correct || a.nickname.localeCompare(b.nickname)),
  };
}
