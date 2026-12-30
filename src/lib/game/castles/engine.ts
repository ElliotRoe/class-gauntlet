import { COUNTDOWN_MS, MAX_PLAYERS, nicknameProblem, normalizeNickname, randomId, type Clock, type Result } from '../engine';
import { withShuffledChoices } from '../choices';
import { cleanTyped, groupTyped, isRight, isTyped, matchKey, parseNumber, teamNumber, typedKey, voteWinner } from '../answers';
import type { Question } from '../types';
import { fillTeam, MAX_TEAMS, MIN_TEAMS, smallestTeam, teamToRemove } from '../teams';
import { randomParts } from './parts';
import {
  BUILD_MS,
  TYPED_VOTE_MS,
  BIG_KNOCK,
  CASTLE_COLORS,
  castleBricks,
  DEFAULT_CASTLES_SETTINGS,
  FLAG_STYLES,
  KEEP_SHAPES,
  SMALL_KNOCK,
  STAMPEDE_KNOCK,
  STAMPEDE_STREAK,
  teamColor,
  TOP_STYLES,
  TOWER_SHAPES,
  stampedeTarget,
  type KeepPart,
  type TowerPart,
  type CastlesPlayer,
  type CastlesSession,
  type CastlesSettings,
  type CastleTeam,
  type CastleColor,
  type Target,
} from './types';

/**
 * The rules of Castles, run by the teacher's tab. Like the other engines,
 * every command checks it is allowed right now, changes the session in place,
 * and returns ok or a message a person can read.
 *
 *   LOBBY ─start→ ANSWERING ─right→ CHOOSING ─chosen→ RESULT ─next→ ANSWERING …
 *   A wrong answer passes the question to the next Team as a Steal; a missed
 *   Steal goes straight to RESULT. When one Castle is left, RESULT ─next→ FINAL.
 *
 * With no student devices the Teams have no members: the teacher judges each
 * answer Right or Wrong (judge) and taps the Castle the Team names, or its
 * Shield (chooseFor). Nothing runs on a clock.
 */

export type CastleRank = { teamId: string; rank: number; bricksLeft: number };

/**
 * How the Teams in the game place: standing Castles first, by Bricks left and
 * then attacks landed; then Rogues, the most recently destroyed first, then by
 * attacks landed. Teams level on every count share a rank.
 */
export function rankCastles(s: CastlesSession): CastleRank[] {
  const max = castleBricks(s.settings);
  const key = (t: CastleTeam) => [t.destroyedOrder === null ? 1 : 0, t.destroyedOrder === null ? max - t.knocked : t.destroyedOrder, t.landed];
  const rows = s.teams.filter((t) => s.order.includes(t.id)).map((t) => ({ team: t, key: key(t) }));
  const compare = (a: number[], b: number[]) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2];
  rows.sort((a, b) => compare(a.key, b.key));
  return rows.map((row) => ({
    teamId: row.team.id,
    rank: rows.findIndex((other) => compare(other.key, row.key) === 0) + 1,
    bricksLeft: row.team.destroyedOrder === null ? Math.max(0, max - row.team.knocked) : 0,
  }));
}

/**
 * The Castles a Team may attack: every other Castle still standing, except the
 * one that took the last attack, unless that's the only one left.
 */
export function castleTargets(s: CastlesSession, teamId: string): string[] {
  const standing = s.teams.filter((t) => t.id !== teamId && t.destroyedOrder === null && s.order.includes(t.id)).map((t) => t.id);
  const fresh = standing.filter((id) => id !== s.lastTargetId);
  return fresh.length ? fresh : standing;
}

/** A change to a Castle: its name, and any of its three parts. */
export type CastlePatch = { name?: string; left?: Partial<TowerPart>; middle?: Partial<KeepPart>; right?: Partial<TowerPart> };

const ok: Result = { ok: true };
const no = (message: string): Result => ({ ok: false, message });

const systemClock: Clock = { now: () => Date.now(), random: () => Math.random() };

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A Team at the start: its own colour and a random Castle. */
const newTeam = (name: string, color: CastleColor, random: () => number): CastleTeam => ({
  id: randomId(random),
  name,
  parts: randomParts(color, random),
  streak: 0,
  stampedes: 0,
  knocked: 0,
  shield: false,
  destroyedOrder: null,
  landed: 0,
});

export function createCastlesSession(input: {
  code: string;
  title: string;
  questions: Question[];
  /** One name per Team; their number is the number of Teams. */
  teamNames: string[];
  settings?: Partial<CastlesSettings>;
  noDevices?: boolean;
  clock?: Clock;
}): CastlesSession {
  const clock = input.clock ?? systemClock;
  const settings = { ...DEFAULT_CASTLES_SETTINGS, ...input.settings };
  const teams = input.teamNames.map((name, i) => newTeam(name, CASTLE_COLORS[i % CASTLE_COLORS.length], clock.random));
  return {
    mode: 'castles',
    version: 1,
    code: input.code,
    createdAt: clock.now(),
    title: input.title,
    ...(input.noDevices ? { noDevices: true } : {}),
    settings,
    players: [],
    teams,
    order: [],
    turn: 0,
    phase: 'LOBBY',
    questions: input.questions.map((q) => ({ ...q, choices: [...q.choices] })),
    deck: input.questions.map((_, i) => i),
    deckPos: 0,
    open: null,
    lastTargetId: null,
    destroyedCount: 0,
    seq: 0,
  };
}

export class CastlesEngine {
  session: CastlesSession;
  readonly clock: Clock;
  readonly kicked = new Set<string>();

  constructor(session: CastlesSession, clock: Clock = systemClock) {
    this.session = session;
    this.clock = clock;
    for (const player of session.players) player.connected = false;
  }

  private changed(): Result {
    this.session.seq++;
    return ok;
  }

  player(id: string): CastlesPlayer | undefined {
    return this.session.players.find((p) => p.id === id);
  }

  team(id: string | null | undefined): CastleTeam | undefined {
    return this.session.teams.find((t) => t.id === id);
  }

  private members(teamId: string): CastlesPlayer[] {
    return this.session.players.filter((p) => p.teamId === teamId);
  }

  // ── Joining ────────────────────────────────────────────────────────────

  join(input: {
    playerId?: string;
    secret?: string;
    nickname: string;
  }): { ok: true; player: CastlesPlayer; rejoined: boolean } | { ok: false; message: string } {
    const s = this.session;
    if (input.playerId && this.kicked.has(input.playerId)) return { ok: false, message: 'Your teacher removed you from this game.' };
    const existing = input.playerId ? this.player(input.playerId) : undefined;
    if (existing) {
      if (existing.secret !== input.secret) return { ok: false, message: 'That seat belongs to another device.' };
      existing.connected = true;
      this.changed();
      return { ok: true, player: existing, rejoined: true };
    }
    if (s.phase === 'ENDED' || s.phase === 'FINAL') return { ok: false, message: 'This game has ended.' };
    if (s.players.length >= MAX_PLAYERS) return { ok: false, message: `This game is full (${MAX_PLAYERS} players).` };
    const nickname = normalizeNickname(input.nickname);
    const problem = nicknameProblem(
      nickname,
      s.players.map((p) => p.nickname),
    );
    if (problem) return { ok: false, message: problem };
    const player: CastlesPlayer = {
      id: randomId(this.clock.random),
      secret: randomId(this.clock.random),
      nickname,
      teamId: null,
      rightVotes: 0,
      joinedAt: this.clock.now(),
      connected: true,
    };
    s.players.push(player);
    if (s.settings.assign === 'auto') this.placeOn(player, this.smallestTeam());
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
    return this.changed();
  }

  endSession(): Result {
    const s = this.session;
    s.phase = 'ENDED';
    s.buildingUntil = null;
    if (s.open) s.open.deadline = null;
    return this.changed();
  }

  // ── Teams ──────────────────────────────────────────────────────────────

  private smallestTeam(): string | null {
    return smallestTeam(this.session.teams, this.session.players);
  }

  /** Puts a student on a Team; a Team that gets its first member after the start joins the end of the turn order. */
  private placeOn(player: CastlesPlayer, teamId: string | null) {
    const s = this.session;
    player.teamId = teamId;
    if (teamId && s.phase !== 'LOBBY' && !s.order.includes(teamId)) s.order.push(teamId);
  }

  /** Where students choose: a student picks their Team in the lobby, or when they arrive late without one. */
  chooseTeam(playerId: string, teamId: string): Result {
    const player = this.player(playerId);
    if (!player) return no('Join the game first.');
    if (this.session.settings.assign !== 'manual') return no('Your teacher sets the teams.');
    if (this.session.phase !== 'LOBBY' && player.teamId) return no('Teams are set for this game.');
    return this.moveToTeam(playerId, teamId);
  }

  /** The teacher moves a student to another Team. */
  moveToTeam(playerId: string, teamId: string): Result {
    const player = this.player(playerId);
    if (!player || !this.team(teamId)) return no('There’s no such team.');
    this.placeOn(player, teamId);
    return this.changed();
  }

  /**
   * Adds a Team in the lobby, in a colour no other Team has. Where the game
   * places students, just enough of them move over to keep the Teams even;
   * where students choose, it waits for them.
   */
  addTeam(name: string): Result {
    const s = this.session;
    if (s.phase !== 'LOBBY') return no('Teams are set once the game starts.');
    if (s.teams.length >= MAX_TEAMS) return no(`A game has at most ${MAX_TEAMS} teams.`);
    const color = CASTLE_COLORS.find((c) => !s.teams.some((t) => teamColor(t) === c))!;
    const team = newTeam(name, color, this.clock.random);
    s.teams.push(team);
    if (s.settings.assign === 'auto') fillTeam(team, s.teams, s.players);
    return this.changed();
  }

  /**
   * Removes a Team in the lobby: the one with the fewest students, the newest
   * of those. Its students join the smallest Teams, or choose again where
   * students choose.
   */
  removeTeam(): Result {
    const s = this.session;
    if (s.phase !== 'LOBBY') return no('Teams are set once the game starts.');
    if (s.teams.length <= MIN_TEAMS) return no(`A game needs at least ${MIN_TEAMS} teams.`);
    const gone = teamToRemove(s.teams, s.players);
    const moving = this.members(gone.id);
    s.teams = s.teams.filter((t) => t !== gone);
    for (const player of moving) player.teamId = null;
    if (s.settings.assign === 'auto') for (const player of moving) player.teamId = this.smallestTeam();
    return this.changed();
  }

  /** Deals every student into the Teams again, as evenly as they go. */
  shuffleTeams(): Result {
    const s = this.session;
    if (s.phase !== 'LOBBY') return no('Teams are set once the game starts.');
    shuffled(s.players, this.clock.random).forEach((player, i) => (player.teamId = s.teams[i % s.teams.length].id));
    return this.changed();
  }

  /** A student changes their Team's Castle, in the lobby only. */
  customize(playerId: string, patch: CastlePatch): Result {
    const player = this.player(playerId);
    if (!player?.teamId) return no('Join a team first.');
    if (this.session.phase !== 'LOBBY') return no('Castles are built before the game starts.');
    return this.applyPatch(player.teamId, patch);
  }

  /** The teacher changes any Castle, at any time (a name that isn't kind, a colour mix-up). */
  customizeFor(teamId: string, patch: CastlePatch): Result {
    return this.applyPatch(teamId, patch);
  }

  private applyPatch(teamId: string, patch: CastlePatch): Result {
    const team = this.team(teamId);
    if (!team) return no('There’s no such team.');
    const valid = (part: Partial<TowerPart | KeepPart> | undefined, shapes: readonly string[]) =>
      !part ||
      ((part.shape === undefined || shapes.includes(part.shape)) &&
        (part.top === undefined || TOP_STYLES.includes(part.top)) &&
        (part.flag === undefined || FLAG_STYLES.includes(part.flag)) &&
        (part.color === undefined || CASTLE_COLORS.includes(part.color)));
    if (!valid(patch.left, TOWER_SHAPES) || !valid(patch.right, TOWER_SHAPES) || !valid(patch.middle, KEEP_SHAPES)) return no('Pick one of the choices.');
    const color = patch.middle?.color;
    if (color && this.session.teams.some((t) => t.id !== teamId && teamColor(t) === color)) return no('Another team has that colour.');
    let name = team.name;
    if (patch.name !== undefined) {
      name = normalizeNickname(patch.name).slice(0, 30);
      if (!name) return no('Give the castle a name.');
    }
    const only = <T extends object>(part: T | undefined) =>
      Object.fromEntries(Object.entries(part ?? {}).filter(([key]) => ['shape', 'top', 'flag', 'color'].includes(key))) as Partial<T>;
    team.name = name;
    team.parts = {
      left: { ...team.parts.left, ...only(patch.left) },
      middle: { ...team.parts.middle, ...only(patch.middle) },
      right: { ...team.parts.right, ...only(patch.right) },
    };
    return this.changed();
  }

  /**
   * The rules can change at any time. A new Brick count keeps the Bricks
   * already knocked out, but never destroys a Castle by itself; new times
   * start with the next clock.
   */
  updateSettings(patch: Partial<Omit<CastlesSettings, 'assign'>>): Result {
    const s = this.session;
    const { assign: _, ...rules } = patch as Partial<CastlesSettings>;
    const next = { ...s.settings, ...rules };
    const whole = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
    if (!whole(next.rightAnswersToDestroy, 1, 10)) return no('A Castle takes 1 to 10 right answers to destroy.');
    if (!whole(next.answerSeconds, 5, 120)) return no('Seconds to answer must be 5 to 120.');
    if (!whole(next.chooseSeconds, 5, 60)) return no('Seconds to choose must be 5 to 60.');
    s.settings = next;
    const max = castleBricks(next);
    for (const team of s.teams) if (team.destroyedOrder === null) team.knocked = Math.min(team.knocked, max - 1);
    return this.changed();
  }

  /** Adds time to the clock that's running now; the rules stay as they are. */
  extendTime(seconds: number): Result {
    const open = this.session.open;
    if (!Number.isFinite(seconds) || seconds <= 0) return no('Add some seconds.');
    if (!open?.deadline) return no('No clock is running.');
    open.deadline = Math.max(open.deadline, this.clock.now()) + seconds * 1000;
    return this.changed();
  }

  // ── Playing ────────────────────────────────────────────────────────────

  /** Shuffles the turn order and opens the first question to the first Team. */
  start(): Result {
    const s = this.session;
    if (s.phase !== 'LOBBY') return no('The game has already started.');
    if (!s.questions.length) return no('There are no questions.');
    for (const player of s.players) if (!player.teamId) player.teamId = this.smallestTeam();
    const playing = s.noDevices ? s.teams : s.teams.filter((team) => this.members(team.id).length);
    if (playing.length < 2) return no(s.noDevices ? 'Castles needs at least two Teams.' : 'Wait until at least two Teams have a student.');
    s.order = shuffled(
      playing.map((team) => team.id),
      this.clock.random,
    );
    s.turn = 0;
    if (s.settings.shuffleQuestions) s.deck = shuffled(s.deck, this.clock.random);
    s.deckPos = 0;
    // The castles go up first; the first question (and its clock) opens once they're built (tick), or when the teacher skips (next).
    s.phase = 'BUILDING';
    s.buildingUntil = this.clock.now() + BUILD_MS;
    return this.changed();
  }

  /** The castles are built: the first Team's turn begins. */
  private built() {
    const s = this.session;
    s.buildingUntil = null;
    this.openQuestion(s.order[s.turn] ?? s.order[0]);
  }

  /** The next question in the deck, going round again (reshuffled if asked) once every question has been asked. */
  private draw(): number {
    const s = this.session;
    if (s.deckPos >= s.deck.length) {
      if (s.settings.shuffleQuestions) s.deck = shuffled(s.deck, this.clock.random);
      s.deckPos = 0;
    }
    return s.deck[s.deckPos++];
  }

  private openQuestion(teamId: string) {
    const s = this.session;
    const index = this.draw();
    const asked = s.questions[index];
    // The question shows after the Countdown, and the Team's clock starts then.
    const opens = this.clock.now() + COUNTDOWN_MS;
    s.open = {
      index,
      question: s.settings.shuffleAnswers && !isTyped(asked) ? withShuffledChoices(asked, this.clock.random) : asked,
      turnTeamId: teamId,
      answeringTeamId: teamId,
      steal: false,
      crossedOut: null,
      votes: [],
      deadline: s.noDevices ? null : opens + s.settings.answerSeconds * 1000,
      countdownUntil: opens,
      ...(isTyped(asked) ? { step: 'typing' as const, typed: [], picks: [] } : {}),
      earned: null,
      targetVotes: [],
      result: null,
    };
    s.phase = 'ANSWERING';
  }

  /** Whether the Countdown before the open question is still running. */
  get counting(): boolean {
    const open = this.session.open;
    return this.session.phase === 'ANSWERING' && open?.countdownUntil != null && this.clock.now() < open.countdownUntil;
  }

  /** Skips the rest of the Countdown: the question shows now, with the Team's whole clock. */
  skipCountdown(): Result {
    const s = this.session;
    const open = s.open;
    if (s.phase !== 'ANSWERING' || open?.countdownUntil == null) return no('No Countdown is running.');
    const early = Math.max(0, open.countdownUntil - this.clock.now());
    open.countdownUntil = null;
    if (open.deadline !== null) open.deadline -= early;
    return this.changed();
  }

  private deadline(seconds: number): number | null {
    return this.session.noDevices ? null : this.clock.now() + seconds * 1000;
  }

  /** A student's vote on the answer, for their Team. Settles once every connected member has voted. */
  answer(playerId: string, choice: number, typed?: string): Result {
    const s = this.session;
    const open = s.open;
    const player = this.player(playerId);
    if (s.phase !== 'ANSWERING' || !open) return no('There’s nothing to answer.');
    if (!player || player.teamId !== open.answeringTeamId) return no('It’s not your Team’s turn.');
    if (this.counting) return no('Wait for the question.');
    if (isTyped(open.question)) return this.type(player.id, typed);
    if (!Number.isInteger(choice) || choice < 0 || choice >= open.question.choices.length) return no('Pick one of the answers.');
    open.votes = open.votes.filter((vote) => vote.playerId !== playerId);
    open.votes.push({ playerId, choice, at: this.clock.now() });
    const voters = this.members(open.answeringTeamId).filter((p) => p.connected);
    if (voters.every((p) => open.votes.some((vote) => vote.playerId === p.id))) this.settleAnswer();
    return this.changed();
  }

  /**
   * A member's typed answer for a Short Answer or Number Answer; it can change
   * until the typing ends, which it does once every connected member has typed.
   */
  private type(playerId: string, typed: unknown): Result {
    const open = this.session.open!;
    if (open.step !== 'typing') return no(open.step === 'voting' ? 'Your Team is voting now.' : 'Your Team’s answer is in.');
    const text = cleanTyped(typed);
    if (!text) return no('Type an answer.');
    if (open.question.kind === 'number' && typedKey(open.question, text) === null) return no('That isn’t a number.');
    open.typed = (open.typed ?? []).filter((t) => t.playerId !== playerId);
    open.typed.push({ playerId, choice: text, at: this.clock.now() });
    const typers = this.members(open.answeringTeamId).filter((p) => p.connected);
    if (typers.every((p) => open.typed!.some((t) => t.playerId === p.id))) this.endTyping();
    return this.changed();
  }

  /** The answers this Team typed, merged by meaning, most common first. */
  typedOptions() {
    const open = this.session.open;
    if (!open) return [];
    return groupTyped(open.question, (open.typed ?? []).map((t) => ({ text: t.choice, at: t.at })), open.acceptedTyped ?? []);
  }

  /**
   * The typing is over. A Number Answer settles on the value most members
   * typed. A Short Answer goes to a vote among what was typed, unless they all
   * typed the same thing.
   */
  private endTyping() {
    const s = this.session;
    const open = s.open!;
    if (open.question.kind === 'number') {
      const top = teamNumber(open.question, (open.typed ?? []).map((t) => ({ text: t.choice, at: t.at })));
      open.teamText = top?.text ?? null;
      this.credit(top?.key ?? null, isRight(open.question, { text: open.teamText }));
      this.judged(isRight(open.question, { text: open.teamText }), null);
      return;
    }
    const options = this.typedOptions();
    if (options.length <= 1) {
      open.teamText = options[0]?.text ?? null;
      this.check();
      return;
    }
    open.step = 'voting';
    open.picks = [];
    open.deadline = s.noDevices ? null : this.clock.now() + TYPED_VOTE_MS;
  }

  /** A member's vote among the Short Answers their Team typed, by its match key; it can change until the vote ends. */
  pick(playerId: string, key: string): Result {
    const s = this.session;
    const open = s.open;
    const player = this.player(playerId);
    if (s.phase !== 'ANSWERING' || open?.step !== 'voting') return no('There’s no vote open.');
    if (!player || player.teamId !== open.answeringTeamId) return no('It’s not your Team’s vote.');
    if (!this.typedOptions().some((o) => o.key === key)) return no('Vote for one of your Team’s answers.');
    open.picks = (open.picks ?? []).filter((p) => p.playerId !== playerId);
    open.picks.push({ playerId, choice: key, at: this.clock.now() });
    const voters = this.members(open.answeringTeamId).filter((p) => p.connected);
    if (voters.every((p) => open.picks!.some((pick) => pick.playerId === p.id))) this.endVoting();
    return this.changed();
  }

  /** The vote is over: the most votes wins, a tie going to the answer typed first. */
  private endVoting() {
    const open = this.session.open!;
    const winner = voteWinner(this.typedOptions(), (open.picks ?? []).map((p) => ({ key: p.choice })));
    open.teamText = winner?.text ?? null;
    this.check();
  }

  /** The Team's Short Answer: right when it matches; otherwise the teacher checks it (with student devices). */
  private check() {
    const s = this.session;
    const open = s.open!;
    const right = isRight(open.question, { text: open.teamText }, open.acceptedTyped ?? []);
    if (right || !open.teamText || s.noDevices) {
      this.credit(open.teamText ? matchKey(open.teamText) : null, right);
      this.judged(right, null);
      return;
    }
    open.step = 'checking';
    open.deadline = null;
  }

  /** The teacher has checked the Team's Short Answer: accepted, it's right; otherwise it's wrong. */
  review(accept: string[]): Result {
    const s = this.session;
    const open = s.open;
    if (s.phase !== 'ANSWERING' || open?.step !== 'checking') return no('There’s no answer to check.');
    const key = matchKey(open.teamText ?? '');
    const right = accept.includes(key);
    if (right) open.acceptedTyped = [...(open.acceptedTyped ?? []), key];
    this.credit(key, right);
    this.judged(right, null);
    return this.changed();
  }

  /** Members who typed (or voted for) the Team's right answer count it as a right vote. */
  private credit(key: string | null, right: boolean) {
    const open = this.session.open!;
    if (!right || key === null) return;
    const q = open.question;
    const ids = new Set([
      ...(open.typed ?? []).filter((t) => typedKey(q, t.choice) === key).map((t) => t.playerId),
      ...(open.picks ?? []).filter((p) => p.choice === key).map((p) => p.playerId),
    ]);
    for (const id of ids) {
      const player = this.player(id);
      if (player) player.rightVotes++;
    }
  }

  /** With no student devices: the teacher's call on the answer the Team gave out loud (a Short Answer). */
  judge(correct: boolean): Result {
    const s = this.session;
    if (!s.noDevices) return no('Students answer on their devices.');
    if (s.phase !== 'ANSWERING' || !s.open) return no('There’s nothing to judge.');
    if (this.counting) this.skipCountdown();
    this.judged(correct, null);
    return this.changed();
  }

  /** With no student devices: the choice the Team said, tapped by the teacher, and checked by the game. */
  answerFor(choice: number): Result {
    const s = this.session;
    const open = s.open;
    if (!s.noDevices) return no('Students answer on their devices.');
    if (s.phase !== 'ANSWERING' || !open) return no('There’s nothing to answer.');
    if (isTyped(open.question)) return no('Enter the answer the Team gave.');
    if (!Number.isInteger(choice) || choice < 0 || choice >= open.question.choices.length) return no('Pick one of the answers.');
    if (open.crossedOut === choice) return no('That answer was already wrong.');
    if (this.counting) this.skipCountdown();
    this.judged(choice === open.question.correct, choice);
    return this.changed();
  }

  /** With no student devices: the number the Team said, typed by the teacher, and checked by the game. */
  answerForTyped(text: string): Result {
    const s = this.session;
    const open = s.open;
    if (!s.noDevices) return no('Students answer on their devices.');
    if (s.phase !== 'ANSWERING' || !open) return no('There’s nothing to answer.');
    if (open.question.kind !== 'number') return no('Mark the answer right or wrong.');
    const clean = cleanTyped(text);
    if (parseNumber(clean) === null) return no('Type the number the Team said.');
    if (this.counting) this.skipCountdown();
    open.teamText = clean;
    this.judged(isRight(open.question, { text: clean }), null);
    return this.changed();
  }

  /** With no student devices: the Castle the Team named, or its Shield. */
  chooseFor(target: Target): Result {
    const s = this.session;
    const open = s.open;
    if (!s.noDevices) return no('Students choose on their devices.');
    if (s.phase !== 'CHOOSING' || !open?.earned) return no('There’s nothing to choose.');
    if (!this.allowed(open.earned.teamId, target)) return no(target === 'shield' ? 'That team can’t raise a Shield now.' : 'That Castle can’t be attacked now.');
    this.resolve(target);
    return this.changed();
  }

  /** The Team's answer: the choice with the most votes, a tie going to the tied choice voted for first. Null when nobody voted. */
  private chosenAnswer(): number | null {
    const open = this.session.open!;
    const counts = new Map<number, number>();
    for (const vote of open.votes) counts.set(vote.choice, (counts.get(vote.choice) ?? 0) + 1);
    const most = Math.max(0, ...counts.values());
    return [...open.votes].sort((a, b) => a.at - b.at).find((vote) => counts.get(vote.choice) === most)?.choice ?? null;
  }

  private settleAnswer() {
    const open = this.session.open!;
    const choice = this.chosenAnswer();
    const correct = choice !== null && choice === open.question.correct;
    if (correct)
      for (const vote of open.votes) {
        const voter = vote.choice === choice ? this.player(vote.playerId) : undefined;
        if (voter) voter.rightVotes++;
      }
    this.judged(correct, choice);
  }

  /** Moves on from an answer: a right one earns an attack; a wrong one goes to the Steal, or ends the question. */
  private judged(correct: boolean, choice: number | null) {
    const s = this.session;
    const open = s.open!;
    const answering = this.team(open.answeringTeamId)!;
    if (correct) {
      const team = answering;
      const rogue = team.destroyedOrder !== null;
      team.streak = rogue ? 0 : team.streak + 1;
      // Three in a row earns a Stampede the Team saves for when it chooses (one at a time).
      if (team.streak >= STAMPEDE_STREAK) {
        team.stampedes = 1;
        team.streak = 0;
      }
      open.earned = rogue
          ? { teamId: team.id, bricks: SMALL_KNOCK, weapon: 'rogues' }
          : open.steal
            ? { teamId: team.id, bricks: SMALL_KNOCK, weapon: 'arrow' }
            : { teamId: team.id, bricks: BIG_KNOCK, weapon: 'cannon' };
      open.targetVotes = [];
      open.deadline = this.deadline(s.settings.chooseSeconds);
      s.phase = 'CHOOSING';
      return;
    }
    answering.streak = 0;
    const stealer = open.steal ? null : this.nextTeamAfter(open.turnTeamId, [open.turnTeamId]);
    if (!stealer) {
      open.result = { kind: 'missed', weapon: null, teamId: null, targetId: null, bricks: 0, destroyed: false };
      open.deadline = null;
      s.phase = 'RESULT';
      return;
    }
    open.steal = true;
    open.crossedOut = choice;
    open.answeringTeamId = stealer;
    open.votes = [];
    open.countdownUntil = null;
    if (isTyped(open.question)) {
      open.missedText = open.teamText ?? null;
      open.teamText = null;
      open.step = 'typing';
      open.typed = [];
      open.picks = [];
    }
    open.deadline = this.deadline(s.settings.answerSeconds);
  }

  /** Whether anyone on a Team can play right now (always, with no student devices). */
  private present(teamId: string): boolean {
    return !!this.session.noDevices || this.members(teamId).some((p) => p.connected);
  }

  /** The next Team in turn order after `teamId` that has someone connected, skipping `except`. */
  private nextTeamAfter(teamId: string, except: string[]): string | null {
    const order = this.session.order;
    const from = order.indexOf(teamId);
    for (let step = 1; step <= order.length; step++) {
      const candidate = order[(from + step) % order.length];
      if (!except.includes(candidate) && this.present(candidate)) return candidate;
    }
    return null;
  }

  /** The Castles a Team may attack right now (see castleTargets). */
  targets(teamId: string): string[] {
    return castleTargets(this.session, teamId);
  }

  /** Whether a Team may raise its Shield instead: it has a Castle and no Shield up. */
  canShield(teamId: string): boolean {
    const team = this.team(teamId);
    return !!team && team.destroyedOrder === null && !team.shield;
  }

  /** Whether a Team may Stampede now: it has one saved and its Castle stands. */
  canStampede(teamId: string): boolean {
    const team = this.team(teamId);
    return !!team && team.destroyedOrder === null && team.stampedes > 0;
  }

  private allowed(teamId: string, target: Target): boolean {
    if (target === 'shield') return this.canShield(teamId);
    const charge = stampedeTarget(target);
    if (charge !== null) return this.canStampede(teamId) && this.targets(teamId).includes(charge);
    return this.targets(teamId).includes(target);
  }

  /** A student's vote on what their Team does with the attack it earned. */
  choose(playerId: string, target: Target): Result {
    const s = this.session;
    const open = s.open;
    const player = this.player(playerId);
    if (s.phase !== 'CHOOSING' || !open?.earned) return no('There’s nothing to choose.');
    if (!player || player.teamId !== open.earned.teamId) return no('It’s not your Team’s choice.');
    if (!this.allowed(open.earned.teamId, target))
      return no(target === 'shield' ? 'Your Team can’t raise a Shield now.' : stampedeTarget(target) !== null && !this.canStampede(open.earned.teamId) ? 'Your Team has no Stampede saved.' : 'You can’t attack that Castle now.');
    open.targetVotes = open.targetVotes.filter((vote) => vote.playerId !== playerId);
    open.targetVotes.push({ playerId, choice: target, at: this.clock.now() });
    const voters = this.members(open.earned.teamId).filter((p) => p.connected);
    if (voters.every((p) => open.targetVotes.some((vote) => vote.playerId === p.id))) this.settleChoice();
    return this.changed();
  }

  /** The Team's choice: the most votes, a tie broken at random among the tied choices; with no votes, a random Castle it may attack. */
  private settleChoice() {
    const open = this.session.open!;
    const teamId = open.earned!.teamId;
    const counts = new Map<Target, number>();
    for (const vote of open.targetVotes) if (this.allowed(teamId, vote.choice)) counts.set(vote.choice, (counts.get(vote.choice) ?? 0) + 1);
    const most = Math.max(0, ...counts.values());
    const tied = most ? [...counts.keys()].filter((target) => counts.get(target) === most) : this.targets(teamId);
    this.resolve(tied[Math.floor(this.clock.random() * tied.length)]);
  }

  private resolve(target: Target) {
    const s = this.session;
    const open = s.open!;
    const attacker = this.team(open.earned!.teamId)!;
    const charge = stampedeTarget(target);
    const { teamId } = open.earned!;
    let { bricks, weapon } = open.earned!;
    if (charge !== null) {
      [bricks, weapon] = [STAMPEDE_KNOCK, 'stampede'];
      attacker.stampedes--;
      target = charge;
    }
    open.deadline = null;
    s.phase = 'RESULT';
    if (target === 'shield') {
      attacker.shield = true;
      open.result = { kind: 'shield', weapon: null, teamId, targetId: teamId, bricks: 0, destroyed: false };
      return;
    }
    const castle = this.team(target)!;
    s.lastTargetId = castle.id;
    if (castle.shield) {
      castle.shield = false;
      open.result = { kind: 'blocked', weapon, teamId, targetId: castle.id, bricks: 0, destroyed: false, landed: false };
      return;
    }
    const bricksBefore = Math.max(0, castleBricks(s.settings) - castle.knocked);
    castle.knocked = Math.min(castleBricks(s.settings), castle.knocked + bricks);
    attacker.landed++;
    const destroyed = castle.knocked >= castleBricks(s.settings);
    if (destroyed) {
      castle.destroyedOrder = ++s.destroyedCount;
      castle.shield = false;
      castle.stampedes = 0;
      castle.streak = 0;
    }
    open.result = { kind: 'knocked', weapon, teamId, targetId: castle.id, bricks, destroyed, landed: false, bricksBefore };
  }

  /** Castles still standing, of the Teams in the game. */
  standing(): CastleTeam[] {
    const s = this.session;
    return s.teams.filter((t) => s.order.includes(t.id) && t.destroyedOrder === null);
  }

  /** Runs out whatever clock is running. True when something changed. */
  tick(): boolean {
    const s = this.session;
    if (s.phase === 'BUILDING') {
      if (this.clock.now() < (s.buildingUntil ?? 0)) return false;
      this.built();
      this.changed();
      return true;
    }
    const open = s.open;
    if (s.phase === 'ANSWERING' && open?.countdownUntil != null && this.clock.now() >= open.countdownUntil) {
      open.countdownUntil = null;
      this.changed();
      return true;
    }
    if (!open?.deadline || this.clock.now() < open.deadline) return false;
    if (s.phase === 'ANSWERING' && open.step === 'typing') this.endTyping();
    else if (s.phase === 'ANSWERING' && open.step === 'voting') this.endVoting();
    else if (s.phase === 'ANSWERING') this.settleAnswer();
    else if (s.phase === 'CHOOSING') this.settleChoice();
    else return false;
    this.changed();
    return true;
  }

  /** How the Teams in the game place (see rankCastles). */
  ranking(): CastleRank[] {
    return rankCastles(this.session);
  }

  /** The projector shows the attack landing: from now on phones show what it did. */
  landed(): Result {
    const r = this.session.open?.result;
    if (this.session.phase !== 'RESULT' || !r || r.landed !== false) return no('Nothing is in flight.');
    r.landed = true;
    return this.changed();
  }

  /** After the result: the next Team's turn, or the final standings once one Castle is left. */
  next(): Result {
    const s = this.session;
    if (s.phase === 'BUILDING') {
      this.built();
      return this.changed();
    }
    if (this.counting) return this.skipCountdown();
    if (s.phase !== 'RESULT' || !s.open) return no('Finish this question first.');
    if (this.standing().length <= 1) {
      s.phase = 'FINAL';
      s.open = null;
      return this.changed();
    }
    const after = s.order[s.turn] ?? s.open.turnTeamId;
    const nextTeam = this.nextTeamAfter(after, []) ?? after;
    s.turn = s.order.indexOf(nextTeam);
    this.openQuestion(nextTeam);
    return this.changed();
  }
}
