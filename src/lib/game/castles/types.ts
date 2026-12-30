import type { Question } from '../types';

/**
 * Everything a Castles Session knows, as plain data. Like the other Game
 * Modes, the teacher's tab owns it, saves it after every change, and sends
 * each screen only what it may see (see views.ts).
 *
 * Teams take turns answering. A right answer earns an attack that knocks
 * Bricks out of another Team's Castle (or raises the Team's Shield); a miss
 * passes the question to the next Team as a Steal for a smaller attack. A Team
 * whose Castle is destroyed plays on as Rogues. The game ends when one Castle
 * is left standing, or when the teacher ends it.
 */

/**
 * A Castle is built from three parts a Team mixes and matches: a left tower,
 * the middle keep and a right tower, each with its own shape, top, flag and
 * colour (see art/castles/castle). The keep's colour is the Team's
 * colour, so no two Teams share it; the towers may be any colour.
 */
export const TOWER_SHAPES = ['round', 'square', 'slim', 'bastion'] as const;
export const KEEP_SHAPES = ['keep', 'gatehouse', 'hall', 'chapel'] as const;
export const TOP_STYLES = ['cone', 'battlements', 'dome', 'spire'] as const;
export const FLAG_STYLES = ['swallowtail', 'pennant', 'banner', 'gonfalon'] as const;
export type TowerShape = (typeof TOWER_SHAPES)[number];
export type KeepShape = (typeof KEEP_SHAPES)[number];
export type TopStyle = (typeof TOP_STYLES)[number];
export type FlagStyle = (typeof FLAG_STYLES)[number];

export const CASTLE_COLORS = ['gules', 'azure', 'or', 'vert', 'purpure', 'tenne', 'sky', 'rose'] as const;
export type CastleColor = (typeof CASTLE_COLORS)[number];

export type TowerPart = { shape: TowerShape; top: TopStyle; flag: FlagStyle; color: CastleColor };
export type KeepPart = { shape: KeepShape; top: TopStyle; flag: FlagStyle; color: CastleColor };
export type CastleParts = { left: TowerPart; middle: KeepPart; right: TowerPart };

/**
 * What an attack is, for the battlefield to show: a cannon for a right
 * answer, an arrow for a Steal, Rogues running at the Castle, or a Stampede.
 */
export type Weapon = 'cannon' | 'arrow' | 'rogues' | 'stampede';

/** Bricks a right answer knocks out; a Steal or a Rogue's right answer; a Stampede. */
export const BIG_KNOCK = 2;
export const SMALL_KNOCK = 1;
export const STAMPEDE_KNOCK = 4;
/** Right answers in a row that earn a Stampede. */
export const STAMPEDE_STREAK = 3;

export type CastlesSettings = {
  /** auto: students are spread evenly as they join. manual: they choose. Set when the room opens. */
  assign: 'auto' | 'manual';
  /** Right answers it takes to destroy a Castle; a Castle has twice this many Bricks. */
  rightAnswersToDestroy: number;
  /** Seconds a Team has to vote on an answer (or, for a Short Answer or Number Answer, to type one). */
  answerSeconds: number;
  /** Seconds a Team has to vote on which Castle to attack, or to raise its Shield. */
  chooseSeconds: number;
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
};

export const DEFAULT_CASTLES_SETTINGS: CastlesSettings = {
  assign: 'auto',
  rightAnswersToDestroy: 5,
  answerSeconds: 30,
  chooseSeconds: 15,
  shuffleQuestions: false,
  shuffleAnswers: true,
};

/** A Team's colour: its keep's. */
export const teamColor = (team: { parts: CastleParts }): CastleColor => team.parts.middle.color;

export const castleBricks = (settings: CastlesSettings): number => settings.rightAnswersToDestroy * 2;

export type CastlesPlayer = {
  id: string;
  secret: string;
  nickname: string;
  /** Null until a student chooses a Team (when students choose). */
  teamId: string | null;
  /** Times this student voted for the right answer. */
  rightVotes: number;
  joinedAt: number;
  connected: boolean;
};

export type CastleTeam = {
  id: string;
  name: string;
  parts: CastleParts;
  /** Right answers in a row (its own turns and Steals); a miss starts it again, and so does earning a Stampede. */
  streak: number;
  /** Stampedes saved to use when the Team chooses (at most one). */
  stampedes: number;
  /** Bricks knocked out of this Team's Castle so far. */
  knocked: number;
  shield: boolean;
  /** 1 for the first Castle destroyed, 2 for the next…; null while it stands. */
  destroyedOrder: number | null;
  /** Attacks this Team landed on other Castles (blocked ones don't count). */
  landed: number;
};

/** What a Team chose to do with an attack it earned: a Castle to attack (by id), its Shield, or a saved Stampede at a Castle. */
export type Target = string;
export const SHIELD = 'shield';
export const stampedeAt = (castleId: string): Target => `stampede:${castleId}`;
/** The Castle a Stampede target charges at, or null when the target isn't a Stampede. */
export const stampedeTarget = (target: Target): string | null => (target.startsWith('stampede:') ? target.slice('stampede:'.length) : null);

/** How long the castles take to build before the first question (ms). */
export const BUILD_MS = 5000;

/** How long a Team has to vote among the Short Answers its members typed (ms). */
export const TYPED_VOTE_MS = 15_000;

export type CastlesPhase =
  /** Students are joining and designing their Castles. */
  | 'LOBBY'
  /** The game has started: the castles are going up on the field before the first question (see BUILD_MS). */
  | 'BUILDING'
  /** A Team is answering the open question (the turn's Team, or the next one on a Steal). */
  | 'ANSWERING'
  /** The Team that answered right chooses which Castle to attack, or raises its Shield. */
  | 'CHOOSING'
  /** What happened is on the board, with the right answer. */
  | 'RESULT'
  /** One Castle is left standing; the standings are up. */
  | 'FINAL'
  | 'ENDED';

export type Vote<T> = { playerId: string; choice: T; at: number };

export type OpenQuestion = {
  /** Index into the session's questions. */
  index: number;
  /** The question as it is asked, its choices shuffled when that rule is on. */
  question: Question;
  /** The Team whose turn it is; the next turn goes to the Team after it, whoever steals. */
  turnTeamId: string;
  /** The Team answering now. */
  answeringTeamId: string;
  steal: boolean;
  /** The choice the turn's Team picked wrong, crossed out for the Steal. */
  crossedOut: number | null;
  votes: Vote<number>[];
  /** When the running clock (answering or choosing) runs out. */
  deadline: number | null;
  /** While the Countdown before the question runs: when it ends. Absent in games saved before it existed. */
  countdownUntil?: number | null;
  /**
   * Short Answer and Number Answer, for the answering Team: every member types
   * (typing); for a Short Answer the Team then votes among what it typed
   * (voting), and an answer that doesn't match waits for the teacher (checking).
   */
  step?: 'typing' | 'voting' | 'checking';
  /** Each member's typed answer. */
  typed?: Vote<string>[];
  /** Each member's vote, by the typed answer's match key. */
  picks?: Vote<string>[];
  /** The Team's answer, once settled. */
  teamText?: string | null;
  /** The typed answer the turn's Team got wrong, shown to the Steal. */
  missedText?: string | null;
  /** Typed Short Answers the teacher accepted (by match key). */
  acceptedTyped?: string[];
  /** The attack a right answer earned, once someone answers right. */
  earned: null | { teamId: string; bricks: number; weapon: Weapon };
  targetVotes: Vote<Target>[];
  result: null | {
    kind: 'knocked' | 'blocked' | 'shield' | 'missed';
    weapon: Weapon | null;
    /** The Team that earned the attack, or null when nobody got it right. */
    teamId: string | null;
    targetId: string | null;
    bricks: number;
    destroyed: boolean;
    /**
     * An attack is decided at once but takes a few seconds to cross the field on the projector:
     * false until it lands there (the projector calls landed()), so phones don't tell the outcome
     * before the big screen shows it. Missing (older saves, a Shield going up, a miss) means landed.
     */
    landed?: boolean;
    /** A knocked Castle's Bricks before the hit. */
    bricksBefore?: number;
  };
};

export type CastlesSession = {
  mode: 'castles';
  version: 1;
  code: string;
  createdAt: number;
  title: string;
  /** Played with no student devices: Teams with no members, and the teacher enters every choice. */
  noDevices?: boolean;
  settings: CastlesSettings;
  players: CastlesPlayer[];
  teams: CastleTeam[];
  /** Team ids in turn order. A Team is in the game once it's here. */
  order: string[];
  /** Index into `order` of the Team whose turn it is (or was last). */
  turn: number;
  phase: CastlesPhase;
  /** While BUILDING: when the castles are built and the first question opens (epoch ms). */
  buildingUntil?: number | null;
  questions: Question[];
  /** The order questions are asked in, and how far through it the game is. */
  deck: number[];
  deckPos: number;
  open: OpenQuestion | null;
  /** The Castle that took the last attack, blocked or not; it can't be attacked again straight away. */
  lastTargetId: string | null;
  destroyedCount: number;
  seq: number;
};
