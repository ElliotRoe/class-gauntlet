import { richShown, type RichQuestion } from '../../rich/text';
import { castleTargets, rankCastles } from './engine';
import { answerText, groupTyped, type TypedGroup } from '../answers';
import { TYPED_VOTE_MS, castleBricks, teamColor, type CastleColor, type CastleParts, type CastlesPhase, type CastlesSession, type Target, type Weapon } from './types';

/**
 * What a Castles screen may see. The projector gets the public view; each
 * student also gets their own seat. Nobody sees the right answer until the
 * question is over (answered right, or missed by the Steal too), and a Team's
 * live tallies go only to its own members.
 */

export type CastleView = {
  id: string;
  name: string;
  parts: CastleParts;
  /** The Team's colour (its keep's). */
  color: CastleColor;
  /** Right answers in a row; three earn a Stampede. */
  streak: number;
  /** Stampedes saved (0 or 1). */
  stampedes: number;
  bricksLeft: number;
  shield: boolean;
  /** Destroyed: the Team plays on as Rogues. */
  rogue: boolean;
  /** In the turn order (Teams with no student yet aren't). */
  inGame: boolean;
  members: { id: string; nickname: string; connected: boolean }[];
};

export type CastlesStanding = { rank: number; teamId: string; name: string; bricksLeft: number; rogue: boolean; landed: number; members: string[] };

export type CastlesView = {
  mode: 'castles';
  seq: number;
  code: string;
  title: string;
  phase: CastlesPhase;
  noDevices: boolean;
  /** Whether students choose their own Team. */
  studentsChoose: boolean;
  maxBricks: number;
  castles: CastleView[];
  /** Team ids in turn order. */
  order: string[];
  turnTeamId: string | null;
  roster: { id: string; nickname: string; teamId: string | null; connected: boolean }[];
  open: null | {
    /** Ms left of the Countdown before the question shows, measured when this view was made; null when it isn't running. */
    countdownMs: number | null;
    /** The Answer Kind: null for Multiple Choice. */
    kind: 'short' | 'number' | null;
    /** Short Answer and Number Answer: where the answering Team is (typing, voting among what it typed, or the teacher checking). */
    step: 'typing' | 'voting' | 'checking' | null;
    /** Hidden (empty) during the Countdown. */
    prompt: string;
    choices: string[];
    /** The typed answers the answering Team votes among, merged with counts; only for that Team's own members. */
    options: TypedGroup[] | null;
    /** Votes per typed answer (by key); only for the answering Team's own members. */
    pickTally: Record<string, number> | null;
    /** The Team's typed answer, once settled; while the teacher checks it, on the teacher's screen only. */
    teamText: string | null;
    /** The typed answer the turn's Team got wrong, for the Steal. */
    missedText: string | null;
    /** Short Answer and Number Answer, once the question is over: the right answer in words. */
    answerText: string | null;
    rich: RichQuestion | null;
    steal: boolean;
    crossedOut: number | null;
    turnTeamId: string;
    answeringTeamId: string;
    answeringName: string;
    voted: number;
    voters: number;
    /** Ms left on the running clock, measured when this view was made, and the clock's full length. */
    remainingMs: number | null;
    clockMs: number;
    earned: null | { teamId: string; teamName: string; bricks: number; weapon: Weapon };
    /** While choosing: the Castles the Team may attack, and whether it may raise its Shield. */
    targets: string[] | null;
    canShield: boolean;
    /** The deciding Team has a Stampede saved and may use it now, at any of `targets`. */
    canStampede: boolean;
    /** Votes per choice, and per target; only for the deciding Team's own members. */
    tally: number[] | null;
    targetTally: Partial<Record<Target, number>> | null;
    correct: number | null;
    explanation: string | null;
    result: null | {
      kind: 'knocked' | 'blocked' | 'shield' | 'missed';
      weapon: Weapon | null;
      teamId: string | null;
      targetId: string | null;
      teamName: string | null;
      targetName: string | null;
      bricks: number;
      destroyed: boolean;
      /** Students only: the attack is still crossing the field on the projector, so its outcome isn't shown yet (their castles read as before it). */
      incoming: boolean;
    };
  };
  standings: CastlesStanding[];
  /** Only in a student's view. */
  me?: {
    id: string;
    nickname: string;
    teamId: string | null;
    canAnswer: boolean;
    canChoose: boolean;
    canCustomize: boolean;
    canChooseTeam: boolean;
    myVote: number | null;
    /** Short Answer and Number Answer: what this student typed, and the typed answer they voted for (by key). */
    myText: string | null;
    myPick: string | null;
    myTarget: Target | null;
  };
};

export function buildCastlesView(session: CastlesSession, options: { now: number; viewerId?: string }): CastlesView {
  const s = session;
  const open = s.open;
  const max = castleBricks(s.settings);
  const nameOf = (teamId: string | null | undefined) => s.teams.find((t) => t.id === teamId)?.name ?? null;
  const membersOf = (teamId: string) => s.players.filter((p) => p.teamId === teamId);
  const viewer = options.viewerId ? s.players.find((p) => p.id === options.viewerId) : undefined;
  // The question is over once it's answered right, or nobody is left to steal it.
  const over = s.phase === 'CHOOSING' || s.phase === 'RESULT';
  const ranking = rankCastles(s);

  const choosing = s.phase === 'CHOOSING' && open?.earned ? open.earned.teamId : null;
  const targets = choosing ? castleTargets(s, choosing) : null;
  const chooser = choosing ? s.teams.find((t) => t.id === choosing) : undefined;
  const canShield = !!chooser && chooser.destroyedOrder === null && !chooser.shield;

  const deciding = s.phase === 'ANSWERING' ? open?.answeringTeamId : choosing;
  const onDecidingTeam = !!viewer && !!deciding && viewer.teamId === deciding;
  const countdownMs =
    s.phase === 'ANSWERING' && open?.countdownUntil != null && options.now < open.countdownUntil ? open.countdownUntil - options.now : null;
  const typedOptions =
    open?.question.kind && s.phase === 'ANSWERING'
      ? groupTyped(open.question, (open.typed ?? []).map((t) => ({ text: t.choice, at: t.at })), open.acceptedTyped ?? [])
      : [];
  // The Team votes on its own answers: whether each one is right stays hidden.
  const voteOptions = typedOptions.map((o) => ({ ...o, right: false }));

  const view: CastlesView = {
    mode: 'castles',
    seq: s.seq,
    code: s.code,
    title: s.title,
    phase: s.phase,
    noDevices: !!s.noDevices,
    studentsChoose: s.settings.assign === 'manual',
    maxBricks: max,
    castles: s.teams.map((t) => ({
      id: t.id,
      name: t.name,
      parts: t.parts,
      color: teamColor(t),
      streak: t.streak,
      stampedes: t.stampedes,
      bricksLeft: t.destroyedOrder === null ? Math.max(0, max - t.knocked) : 0,
      shield: t.shield,
      rogue: t.destroyedOrder !== null,
      inGame: s.phase === 'LOBBY' ? !!s.noDevices || membersOf(t.id).length > 0 : s.order.includes(t.id),
      members: membersOf(t.id).map((p) => ({ id: p.id, nickname: p.nickname, connected: p.connected })),
    })),
    order: s.order,
    turnTeamId: open?.turnTeamId ?? null,
    roster: s.players.map((p) => ({ id: p.id, nickname: p.nickname, teamId: p.teamId, connected: p.connected })),
    open: open
      ? {
          countdownMs,
          kind: open.question.kind ?? null,
          step: s.phase === 'ANSWERING' ? (open.step ?? null) : null,
          prompt: countdownMs === null ? open.question.prompt : '',
          choices: countdownMs === null ? open.question.choices : [],
          options: onDecidingTeam && s.phase === 'ANSWERING' && open.step === 'voting' ? voteOptions : null,
          pickTally:
            onDecidingTeam && s.phase === 'ANSWERING' && open.step === 'voting'
              ? (open.picks ?? []).reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.choice]: (acc[p.choice] ?? 0) + 1 }), {})
              : null,
          teamText: open.step === 'checking' && s.phase === 'ANSWERING' ? (viewer ? null : (open.teamText ?? null)) : over ? (open.teamText ?? null) : null,
          missedText: open.missedText ?? null,
          answerText: over && open.question.kind ? answerText(open.question) : null,
          rich: richShown(open.question, countdownMs === null, over),
          steal: open.steal,
          crossedOut: open.crossedOut,
          turnTeamId: open.turnTeamId,
          answeringTeamId: open.answeringTeamId,
          answeringName: nameOf(open.answeringTeamId) ?? 'A team',
          voted:
            s.phase === 'CHOOSING'
              ? open.targetVotes.length
              : open.step === 'typing'
                ? (open.typed ?? []).length
                : open.step === 'voting'
                  ? (open.picks ?? []).length
                  : open.votes.length,
          voters: deciding ? membersOf(deciding).filter((p) => p.connected).length : 0,
          remainingMs: open.deadline === null ? null : Math.max(0, open.deadline - options.now),
          clockMs: s.phase === 'CHOOSING' ? s.settings.chooseSeconds * 1000 : open.step === 'voting' ? TYPED_VOTE_MS : s.settings.answerSeconds * 1000,
          earned: open.earned ? { ...open.earned, teamName: nameOf(open.earned.teamId) ?? 'A team' } : null,
          targets,
          canShield,
          canStampede: !!chooser && chooser.destroyedOrder === null && chooser.stampedes > 0,
          tally:
            onDecidingTeam && s.phase === 'ANSWERING' && !open.question.kind
              ? open.question.choices.map((_, i) => open.votes.filter((vote) => vote.choice === i).length)
              : null,
          targetTally:
            onDecidingTeam && s.phase === 'CHOOSING'
              ? open.targetVotes.reduce<Partial<Record<Target, number>>>((acc, vote) => ({ ...acc, [vote.choice]: (acc[vote.choice] ?? 0) + 1 }), {})
              : null,
          correct: over ? open.question.correct : null,
          explanation: over ? open.question.explanation?.trim() || null : null,
          result: open.result
            ? {
                kind: open.result.kind,
                weapon: open.result.weapon,
                teamId: open.result.teamId,
                targetId: open.result.targetId,
                teamName: nameOf(open.result.teamId),
                targetName: nameOf(open.result.targetId),
                bricks: open.result.bricks,
                destroyed: open.result.destroyed,
                incoming: !!viewer && open.result.landed === false,
              }
            : null,
        }
      : null,
    standings: ranking.map((row) => {
      const team = s.teams.find((t) => t.id === row.teamId)!;
      return {
        rank: row.rank,
        teamId: team.id,
        name: team.name,
        bricksLeft: row.bricksLeft,
        rogue: team.destroyedOrder !== null,
        landed: team.landed,
        members: membersOf(team.id).map((p) => p.nickname),
      };
    }),
  };

  // A student sees the target as it was until the attack lands on the projector.
  const r = open?.result;
  if (viewer && s.phase === 'RESULT' && r && r.landed === false && r.targetId) {
    view.castles = view.castles.map((c) => {
      if (c.id !== r.targetId) return c;
      if (r.kind === 'blocked') return { ...c, shield: true };
      return { ...c, rogue: false, bricksLeft: r.bricksBefore ?? c.bricksLeft + r.bricks };
    });
  }

  if (viewer) {
    view.me = {
      id: viewer.id,
      nickname: viewer.nickname,
      teamId: viewer.teamId,
      canAnswer: s.phase === 'ANSWERING' && onDecidingTeam && countdownMs === null && (!open?.step || open.step === 'typing'),
      canChoose: s.phase === 'CHOOSING' && onDecidingTeam,
      canCustomize: s.phase === 'LOBBY' && !!viewer.teamId,
      canChooseTeam: s.settings.assign === 'manual' && (s.phase === 'LOBBY' || !viewer.teamId),
      myVote: s.phase === 'ANSWERING' ? (open?.votes.find((vote) => vote.playerId === viewer.id)?.choice ?? null) : null,
      myText: s.phase === 'ANSWERING' ? (open?.typed?.find((t) => t.playerId === viewer.id)?.choice ?? null) : null,
      myPick: s.phase === 'ANSWERING' && open?.step === 'voting' ? (open.picks?.find((p) => p.playerId === viewer.id)?.choice ?? null) : null,
      myTarget: s.phase === 'CHOOSING' ? (open?.targetVotes.find((vote) => vote.playerId === viewer.id)?.choice ?? null) : null,
    };
  }
  return view;
}
