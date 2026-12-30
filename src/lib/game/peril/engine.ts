import {
  MAX_PLAYERS,
  nicknameProblem,
  normalizeNickname,
  randomId,
  type Clock,
  type Result,
} from '../engine';
import { withShuffledChoices } from '../choices';
import { cleanTyped, isRight, isTyped, matchKey, parseNumber, typedKey } from '../answers';
import { fillTeam, MAX_TEAMS, MIN_TEAMS, smallestTeam, teamToRemove } from '../teams';
import {
  BUZZ_GRACE_MS,
  DEFAULT_PERIL_SETTINGS,
  type Column,
  type PerilPlayer,
  type PerilSession,
  type PerilSettings,
  type Team,
  type Tile,
} from './types';

/**
 * The rules of Peril!, run by the teacher's tab. Like Champion's Engine,
 * every command checks it is allowed right now, changes the session in
 * place, and returns ok or a message a person can read.
 *
 *   LOBBY ─startBoard→ BOARD ─pickTile→ READING ─armBuzzers→ BUZZING ─buzz→ ANSWERING ─answer→ REVEAL ─next→ BOARD …
 *   A Treasure Trove goes BOARD ─pickTile→ WAGERING ─wagers in→ ANSWERING.
 *   When every Tile is played, REVEAL ─next→ FINAL ─startBoard→ BOARD …
 *
 * With no student devices the Teams have no members: the teacher taps the Team that
 * buzzed (buzzFor), the choice it gave (answerFor) and a Treasure Trove's
 * Wager (wagerFor). Only the Buzz has a clock.
 *
 * A Short Answer or Number Answer is typed by the student who buzzed, for their
 * Team (on a Team's Treasure Trove, by whichever member sends one first). A
 * typed Short Answer that didn't match waits for the teacher to check it.
 */

const ok: Result = { ok: true };
const no = (message: string): Result => ({ ok: false, message });

export { BUZZ_GRACE_MS };

const SECONDS_RULES = [
  ['buzzSeconds', 'Seconds to buzz', 3, 60],
  ['answerSeconds', 'Seconds to answer', 3, 600],
  ['voteSeconds', 'Seconds for a Team to vote', 5, 600],
  ['wagerSeconds', 'Seconds to wager', 5, 60],
] as const;

const systemClock: Clock = { now: () => Date.now(), random: () => Math.random() };

const newTeam = (name: string, random: () => number): Team => ({ id: randomId(random), name, points: 0 });

export function createPerilSession(input: {
  code: string;
  settings?: Partial<PerilSettings>;
  noDevices?: boolean;
  clock?: Clock;
}): PerilSession {
  const clock = input.clock ?? systemClock;
  const settings = { ...DEFAULT_PERIL_SETTINGS, ...input.settings };
  return {
    mode: 'peril',
    version: 1,
    code: input.code,
    createdAt: clock.now(),
    ...(input.noDevices ? { noDevices: true } : {}),
    settings,
    players: [],
    teams: (settings.teams?.names ?? []).map((name) => newTeam(name, clock.random)),
    phase: 'LOBBY',
    board: [],
    played: [],
    control: null,
    open: null,
    boardsPlayed: 0,
    draft: null,
    seq: 0,
  };
}

export class PerilEngine {
  session: PerilSession;
  readonly clock: Clock;
  readonly kicked = new Set<string>();

  constructor(session: PerilSession, clock: Clock = systemClock) {
    this.session = session;
    this.clock = clock;
    for (const player of session.players) player.connected = false;
  }

  private changed(): Result {
    this.session.seq++;
    return ok;
  }

  player(id: string): PerilPlayer | undefined {
    return this.session.players.find((p) => p.id === id);
  }

  /** Who scores for a student: the student in Solo, their Team in Teams. */
  contenderOf(playerId: string): string | null {
    const player = this.player(playerId);
    if (!player) return null;
    return this.session.settings.teams ? player.teamId : player.id;
  }

  /** Every contender who can play: each student in Solo, each Team with a member in Teams, every Team with no student devices. */
  contenders(): string[] {
    const s = this.session;
    if (!s.settings.teams) return s.players.map((p) => p.id);
    if (s.noDevices) return s.teams.map((team) => team.id);
    return s.teams
      .filter((team) => s.players.some((p) => p.teamId === team.id))
      .map((team) => team.id);
  }

  tileAt(column: number, row: number): Tile | undefined {
    return this.session.board[column]?.tiles[row];
  }

  get openTile(): Tile | undefined {
    const open = this.session.open;
    return open ? this.tileAt(open.column, open.row) : undefined;
  }

  // ── Joining ────────────────────────────────────────────────────────────

  join(input: {
    playerId?: string;
    secret?: string;
    nickname: string;
  }): { ok: true; player: PerilPlayer; rejoined: boolean } | { ok: false; message: string } {
    const s = this.session;
    if (input.playerId && this.kicked.has(input.playerId))
      return { ok: false, message: 'Your teacher removed you from this game.' };
    const existing = input.playerId ? this.player(input.playerId) : undefined;
    if (existing) {
      if (existing.secret !== input.secret)
        return { ok: false, message: 'That seat belongs to another device.' };
      existing.connected = true;
      this.changed();
      return { ok: true, player: existing, rejoined: true };
    }
    if (s.phase === 'ENDED') return { ok: false, message: 'This game has ended.' };
    if (s.players.length >= MAX_PLAYERS)
      return { ok: false, message: `This game is full (${MAX_PLAYERS} players).` };
    const nickname = normalizeNickname(input.nickname);
    const problem = nicknameProblem(
      nickname,
      s.players.map((p) => p.nickname),
    );
    if (problem) return { ok: false, message: problem };
    const player: PerilPlayer = {
      id: randomId(this.clock.random),
      secret: randomId(this.clock.random),
      nickname,
      teamId: null,
      points: 0,
      rightVotes: 0,
      buzzesWon: 0,
      joinedAt: this.clock.now(),
      connected: true,
    };
    s.players.push(player);
    if (s.settings.teams?.assign === 'auto') player.teamId = this.smallestTeam();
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
    this.session.phase = 'ENDED';
    this.session.open = null;
    return this.changed();
  }

  /** The rules can change in the lobby and between boards. Whether there are Teams is set when the room opens. */
  updateSettings(settings: Partial<Omit<PerilSettings, 'teams'>>): Result {
    const s = this.session;
    if (s.phase !== 'LOBBY' && s.phase !== 'FINAL') return no('Change the rules between boards.');
    const { teams: _, ...rules } = settings as Partial<PerilSettings>;
    const next = { ...s.settings, ...rules };
    for (const [key, label, min, max] of SECONDS_RULES) {
      const value = next[key];
      if (!Number.isInteger(value) || value < min || value > max) return no(`${label} must be ${min} to ${max}.`);
    }
    s.settings = next;
    return this.changed();
  }

    // ── Teams ──────────────────────────────────────────────────────────────

  private smallestTeam(): string | null {
    return smallestTeam(this.session.teams, this.session.players);
  }

  /** Where students choose: a student picks their Team in the lobby, or when they arrive late without one. */
  chooseTeam(playerId: string, teamId: string): Result {
    const player = this.player(playerId);
    if (!player) return no('Join the game first.');
    if (this.session.settings.teams?.assign !== 'manual') return no('Your teacher sets the teams.');
    if (this.session.phase !== 'LOBBY' && player.teamId) return no('Teams are set for this board.');
    return this.moveToTeam(playerId, teamId);
  }

  /** The teacher moves a student to another Team. */
  moveToTeam(playerId: string, teamId: string): Result {
    const player = this.player(playerId);
    if (!player || !this.session.teams.some((team) => team.id === teamId))
      return no('There’s no such team.');
    player.teamId = teamId;
    return this.changed();
  }

  renameTeam(teamId: string, name: string): Result {
    const team = this.session.teams.find((t) => t.id === teamId);
    const clean = normalizeNickname(name);
    if (!team || !clean) return no('Give the team a name.');
    team.name = clean.slice(0, 40);
    return this.changed();
  }

  /**
   * Adds a Team in the lobby. Where the game places students, just enough of
   * them move over to keep the Teams even; where students choose, it waits for them.
   */
  addTeam(name: string): Result {
    const s = this.session;
    if (!s.settings.teams) return no('This game is played solo.');
    if (s.phase !== 'LOBBY') return no('Teams are set once the game starts.');
    if (s.teams.length >= MAX_TEAMS) return no(`A game has at most ${MAX_TEAMS} teams.`);
    const team = newTeam(name, this.clock.random);
    s.teams.push(team);
    if (s.settings.teams.assign === 'auto') fillTeam(team, s.teams, s.players);
    return this.changed();
  }

  /**
   * Removes a Team in the lobby: the one with the fewest students, the newest
   * of those. Its students join the smallest Teams, or choose again where
   * students choose.
   */
  removeTeam(): Result {
    const s = this.session;
    if (!s.settings.teams) return no('This game is played solo.');
    if (s.phase !== 'LOBBY') return no('Teams are set once the game starts.');
    if (s.teams.length <= MIN_TEAMS) return no(`A game needs at least ${MIN_TEAMS} teams.`);
    const gone = teamToRemove(s.teams, s.players);
    const moving = s.players.filter((p) => p.teamId === gone.id);
    s.teams = s.teams.filter((t) => t !== gone);
    for (const player of moving) player.teamId = null;
    if (s.settings.teams.assign === 'auto') for (const player of moving) player.teamId = this.smallestTeam();
    return this.changed();
  }

  /** Deals every student into the Teams again, as evenly as they go. */
  shuffleTeams(): Result {
    const s = this.session;
    if (!s.teams.length) return no('This game is played solo.');
    const players = [...s.players];
    for (let i = players.length - 1; i > 0; i--) {
      const j = Math.floor(this.clock.random() * (i + 1));
      [players[i], players[j]] = [players[j], players[i]];
    }
    players.forEach((player, i) => (player.teamId = s.teams[i % s.teams.length].id));
    return this.changed();
  }

  // ── The board ──────────────────────────────────────────────────────────

  /** Deals a Board and gives Control to a random contender. */
  startBoard(board: Column[]): Result {
    const s = this.session;
    if (s.phase !== 'LOBBY' && s.phase !== 'FINAL') return no('A board is already being played.');
    if (!board.some((column) => column.tiles.length)) return no('The board has no questions.');
    for (const player of s.players)
      if (s.teams.length && !player.teamId) player.teamId = this.smallestTeam();
    const contenders = this.contenders();
    if (!contenders.length) return no('Wait for a student to join.');
    s.board = board;
    s.played = [];
    s.open = null;
    s.control = contenders[Math.floor(this.clock.random() * contenders.length)];
    s.phase = 'BOARD';
    return this.changed();
  }

  /** The student with Control picks a Tile, or the teacher does (no `playerId`). */
  pickTile(column: number, row: number, playerId?: string): Result {
    const s = this.session;
    if (s.phase !== 'BOARD') return no('Wait for the board.');
    if (playerId !== undefined && this.contenderOf(playerId) !== s.control)
      return no('It’s not your pick.');
    const tile = this.tileAt(column, row);
    if (!tile || s.played.includes(`${column}:${row}`)) return no('That tile has been played.');
    // The board holds its own copy of each question, so the shuffled choices are what every screen reads.
    if (s.settings.shuffleAnswers && !isTyped(tile.question)) tile.question = withShuffledChoices(tile.question, this.clock.random);
    s.open = {
      column,
      row,
      answering: null,
      buzzer: null,
      lockedOut: [],
      votes: [],
      wagers: [],
      wager: null,
      deadline: null,
      result: null,
    };
    if (!tile.treasureTrove) {
      s.phase = 'READING';
      return this.changed();
    }
    // A Treasure Trove belongs to whoever found it: no buzzers.
    s.open.answering = s.control;
    s.open.buzzer = s.settings.teams ? null : s.control;
    s.open.deadline = s.noDevices ? null : this.clock.now() + s.settings.wagerSeconds * 1000;
    s.phase = 'WAGERING';
    return this.changed();
  }

  /** The most a contender may wager: their score, or 500 if that's more. */
  maxWager(contender: string): number {
    const holder =
      this.session.teams.find((team) => team.id === contender) ?? this.player(contender);
    return Math.max(holder?.points ?? 0, 500);
  }

  /** In Teams every member enters a number; the Wager is their median. */
  wager(playerId: string, amount: number): Result {
    const s = this.session;
    const open = s.open;
    if (s.phase !== 'WAGERING' || !open) return no('There’s nothing to wager on.');
    if (this.contenderOf(playerId) !== open.answering)
      return no('This Treasure Trove isn’t yours.');
    if (!Number.isFinite(amount)) return no('Enter a number of points.');
    const clamped = Math.min(this.maxWager(open.answering!), Math.max(5, Math.floor(amount)));
    open.wagers = open.wagers.filter((w) => w.playerId !== playerId);
    open.wagers.push({ playerId, amount: clamped });
    const members = s.players.filter(
      (p) => p.connected && this.contenderOf(p.id) === open.answering,
    );
    if (members.every((p) => open.wagers.some((w) => w.playerId === p.id)))
      return this.settleWager();
    return this.changed();
  }

  private settleWager(): Result {
    const s = this.session;
    const open = s.open!;
    const amounts = open.wagers.map((w) => w.amount).sort((a, b) => a - b);
    const middle = amounts.length >> 1;
    open.wager = !amounts.length
      ? 5
      : amounts.length % 2
        ? amounts[middle]
        : Math.floor((amounts[middle - 1] + amounts[middle]) / 2);
    open.deadline = s.noDevices
      ? null
      : this.clock.now() +
        (s.settings.teams ? s.settings.voteSeconds : s.settings.answerSeconds) * 1000;
    s.phase = 'ANSWERING';
    return this.changed();
  }

  /** With no student devices: the Wager the Team with the Treasure Trove says out loud. */
  wagerFor(amount: number): Result {
    const s = this.session;
    const open = s.open;
    if (!s.noDevices) return no('Students wager on their devices.');
    if (s.phase !== 'WAGERING' || !open?.answering) return no('There’s nothing to wager on.');
    if (!Number.isFinite(amount)) return no('Enter a number of points.');
    const clamped = Math.min(this.maxWager(open.answering), Math.max(5, Math.floor(amount)));
    open.wagers = [{ playerId: open.answering, amount: clamped }];
    return this.settleWager();
  }

  armBuzzers(): Result {
    const s = this.session;
    if (s.phase !== 'READING') return no('There’s no tile waiting for buzzers.');
    return this.arm();
  }

  private arm(): Result {
    const s = this.session;
    s.phase = 'BUZZING';
    s.open!.deadline = this.clock.now() + s.settings.buzzSeconds * 1000;
    return this.changed();
  }

  buzz(playerId: string): Result {
    const s = this.session;
    const open = s.open;
    if (s.phase !== 'BUZZING' || !open)
      return no(s.phase === 'READING' ? 'Wait for the buzzers.' : 'Too late!');
    const contender = this.contenderOf(playerId);
    if (!contender) return no('Join a team first.');
    if (open.lockedOut.includes(contender)) return no('You’ve had your try at this one.');
    open.answering = contender;
    open.buzzer = playerId;
    open.votes = [];
    open.typed = null;
    open.buzzedAt = this.clock.now();
    // A typed answer comes from the student who buzzed alone, so it gets the answer time, not a Team vote's.
    open.deadline =
      this.clock.now() +
      (s.settings.teams && !isTyped(this.openTile!.question) ? s.settings.voteSeconds : s.settings.answerSeconds) * 1000;
    s.phase = 'ANSWERING';
    return this.changed();
  }

  /** With no student devices: the Team that buzzed first, as the teacher saw it. */
  buzzFor(contender: string): Result {
    const s = this.session;
    const open = s.open;
    if (!s.noDevices) return no('Students buzz on their devices.');
    if (s.phase !== 'BUZZING' || !open) return no('The buzzers aren’t armed.');
    if (!this.contenders().includes(contender)) return no('There’s no such team.');
    if (open.lockedOut.includes(contender)) return no('That team has had its try at this one.');
    open.answering = contender;
    open.buzzer = null;
    open.votes = [];
    open.deadline = null;
    s.phase = 'ANSWERING';
    return this.changed();
  }

  /** With no student devices: the answer the Team gave out loud. */
  answerFor(choice: number): Result {
    const s = this.session;
    const open = s.open;
    const tile = this.openTile;
    if (!s.noDevices) return no('Students answer on their devices.');
    if (s.phase !== 'ANSWERING' || !open?.answering || !tile) return no('There’s nothing to answer.');
    if (isTyped(tile.question)) return no('Enter the answer they gave.');
    if (!Number.isInteger(choice) || choice < 0 || choice >= tile.question.choices.length)
      return no('Pick one of the answers.');
    open.votes = [{ playerId: open.answering, choice, at: this.clock.now() }];
    return this.settle();
  }

  /** With no student devices, a Short Answer or Number Answer: the teacher's Right or Wrong, or the number the Team said. */
  answerForTyped(input: { judged?: boolean; text?: string }): Result {
    const s = this.session;
    const open = s.open;
    const tile = this.openTile;
    if (!s.noDevices) return no('Students answer on their devices.');
    if (s.phase !== 'ANSWERING' || !open?.answering || !tile) return no('There’s nothing to answer.');
    if (tile.question.kind === 'short') {
      if (typeof input.judged !== 'boolean') return no('Mark the answer right or wrong.');
      open.judged = input.judged;
    } else if (tile.question.kind === 'number') {
      const text = cleanTyped(input.text);
      if (parseNumber(text) === null) return no('Type the number they said.');
      open.typed = text;
    } else return no('Pick one of the answers.');
    return this.settle();
  }

  /** A typed answer for the Team: from the student who buzzed (or, on a Team's Treasure Trove, any member). */
  answerTyped(playerId: string, typed: string): Result {
    const s = this.session;
    const open = s.open;
    const tile = this.openTile;
    if (s.phase !== 'ANSWERING' || !open || !tile || open.checking) return no('There’s nothing to answer.');
    if (!isTyped(tile.question)) return no('Pick one of the answers.');
    const answering = open.buzzer ? open.buzzer === playerId : this.contenderOf(playerId) === open.answering;
    if (!answering) return no(open.buzzer ? 'The student who buzzed answers for the Team.' : 'It’s not your turn to answer.');
    const text = cleanTyped(typed);
    if (!text) return no('Type an answer.');
    if (tile.question.kind === 'number' && typedKey(tile.question, text) === null) return no('That isn’t a number.');
    open.typed = text;
    open.votes = [{ playerId, choice: -1, at: this.clock.now() }];
    return this.settle();
  }

  /** The teacher has checked the typed Short Answer that didn't match: accepted or not, it's scored. */
  review(accept: string[]): Result {
    const s = this.session;
    const open = s.open;
    if (s.phase !== 'ANSWERING' || !open?.checking) return no('There’s no answer to check.');
    const key = matchKey(open.typed ?? '');
    open.acceptedTyped = [...(open.acceptedTyped ?? []), ...accept.filter((k) => k === key)];
    open.checking = false;
    return this.settle();
  }

  answer(playerId: string, choice: number): Result {
    const s = this.session;
    const open = s.open;
    const tile = this.openTile;
    if (s.phase !== 'ANSWERING' || !open || !tile) return no('There’s nothing to answer.');
    const answering = s.settings.teams
      ? this.contenderOf(playerId) === open.answering
      : open.buzzer === playerId;
    if (!answering) return no('It’s not your turn to answer.');
    if (open.buzzedAt != null && this.clock.now() < open.buzzedAt + BUZZ_GRACE_MS) return no('Look at the answers first.');
    if (isTyped(tile.question)) return no('Type your answer.');
    if (!Number.isInteger(choice) || choice < 0 || choice >= tile.question.choices.length)
      return no('Pick one of the answers.');
    open.votes = open.votes.filter((vote) => vote.playerId !== playerId);
    open.votes.push({ playerId, choice, at: this.clock.now() });
    const voters = s.players.filter(
      (p) => p.connected && this.contenderOf(p.id) === open.answering,
    );
    if (voters.every((p) => open.votes.some((vote) => vote.playerId === p.id)))
      return this.settle();
    return this.changed();
  }

  /**
   * The answer the votes settle on: the most votes, a tie going to the
   * buzzer's choice, or else to the tied choice voted for first.
   */
  private chosen(): number | null {
    const open = this.session.open!;
    const counts = new Map<number, number>();
    for (const vote of open.votes) counts.set(vote.choice, (counts.get(vote.choice) ?? 0) + 1);
    const most = Math.max(0, ...counts.values());
    const tied = open.votes
      .filter((vote) => counts.get(vote.choice) === most)
      .sort((a, b) => a.at - b.at);
    return (tied.find((vote) => vote.playerId === open.buzzer) ?? tied[0])?.choice ?? null;
  }

  private addPoints(contender: string, points: number) {
    const holder =
      this.session.teams.find((team) => team.id === contender) ?? this.player(contender);
    if (holder) holder.points += points;
  }

  /**
   * Scores the answer in. A right answer takes the Tile and Control. A wrong
   * one may cost the Tile's value, and buzzers re-arm for whoever hasn't
   * tried yet; when nobody is left, the answer shows.
   */
  private settle(): Result {
    const s = this.session;
    const open = s.open!;
    const tile = this.openTile!;
    const contender = open.answering!;
    const q = tile.question;
    const typed = isTyped(q);
    // A typed Short Answer that didn't match waits for the teacher, once.
    if (typed && q.kind === 'short' && !s.noDevices && open.typed && !open.checking && !isRight(q, { text: open.typed }, open.acceptedTyped ?? []) && !open.acceptedTyped) {
      open.checking = true;
      open.deadline = null;
      return this.changed();
    }
    const choice = typed ? null : this.chosen();
    const correct = typed
      ? (open.judged ?? isRight(q, { text: open.typed }, open.acceptedTyped ?? []))
      : choice === q.correct;
    const stake = open.wager ?? tile.value;
    const points = correct
      ? stake
      : open.wager !== null || s.settings.wrongAnswerPenalty
        ? -stake
        : 0;
    this.addPoints(contender, points);
    open.result = { contender, choice, correct, points, ...(typed ? { text: open.typed ?? null } : {}) };
    if (correct) {
      s.control = contender;
      const buzzer = open.buzzer && this.player(open.buzzer);
      if (buzzer) buzzer.buzzesWon++;
      for (const vote of open.votes) {
        const voter = (typed || vote.choice === choice) && this.player(vote.playerId);
        if (voter) voter.rightVotes++;
      }
    } else {
      open.lockedOut.push(contender);
      open.answering = null;
      open.buzzer = null;
      open.typed = null;
      open.judged = null;
      delete open.acceptedTyped;
      if (open.wager === null && this.contenders().some((c) => !open.lockedOut.includes(c)))
        return this.arm();
    }
    return this.reveal();
  }

  private reveal(): Result {
    const s = this.session;
    s.open!.deadline = null;
    s.phase = 'REVEAL';
    return this.changed();
  }

  /** Adds time to whichever clock is running (buzzing, answering, wagering); the rules stay as they are. */
  extendTime(seconds: number): Result {
    const open = this.session.open;
    if (!Number.isFinite(seconds) || seconds <= 0) return no('Add some seconds.');
    if (!open?.deadline) return no('No clock is running.');
    open.deadline = Math.max(open.deadline, this.clock.now()) + seconds * 1000;
    return this.changed();
  }

  /** Runs out whatever clock is running. True when something changed. */
  tick(): boolean {
    const s = this.session;
    const open = s.open;
    if (!open?.deadline || this.clock.now() < open.deadline) return false;
    if (s.phase === 'BUZZING') {
      open.result = { contender: null, choice: null, correct: false, points: 0 };
      this.reveal();
    } else if (s.phase === 'ANSWERING') this.settle();
    else if (s.phase === 'WAGERING') this.settleWager();
    else return false;
    return true;
  }

  next(): Result {
    const s = this.session;
    if (s.phase !== 'REVEAL' || !s.open) return no('Finish this tile first.');
    s.played.push(`${s.open.column}:${s.open.row}`);
    s.open = null;
    const tiles = s.board.reduce((n, column) => n + column.tiles.length, 0);
    if (s.played.length < tiles) s.phase = 'BOARD';
    else {
      s.phase = 'FINAL';
      s.boardsPlayed++;
    }
    return this.changed();
  }
}
