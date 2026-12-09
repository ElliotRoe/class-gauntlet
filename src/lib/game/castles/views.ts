import { richShown, type RichQuestion } from '../../rich/text';
import { castleTargets, rankCastles } from './engine';
import { castleBricks, teamColor, type CastleColor, type CastleParts, type CastlesPhase, type CastlesSession, type Target, type Weapon } from './types';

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
    prompt: string;
    choices: string[];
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
          prompt: open.question.prompt,
          choices: open.question.choices,
          rich: richShown(open.question, true, over),
          steal: open.steal,
          crossedOut: open.crossedOut,
          turnTeamId: open.turnTeamId,
          answeringTeamId: open.answeringTeamId,
          answeringName: nameOf(open.answeringTeamId) ?? 'A team',
          voted: s.phase === 'CHOOSING' ? open.targetVotes.length : open.votes.length,
          voters: deciding ? membersOf(deciding).filter((p) => p.connected).length : 0,
          remainingMs: open.deadline === null ? null : Math.max(0, open.deadline - options.now),
          clockMs: (s.phase === 'CHOOSING' ? s.settings.chooseSeconds : s.settings.answerSeconds) * 1000,
          earned: open.earned ? { ...open.earned, teamName: nameOf(open.earned.teamId) ?? 'A team' } : null,
          targets,
          canShield,
          canStampede: !!chooser && chooser.destroyedOrder === null && chooser.stampedes > 0,
          tally:
            onDecidingTeam && s.phase === 'ANSWERING'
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

  if (viewer) {
    view.me = {
      id: viewer.id,
      nickname: viewer.nickname,
      teamId: viewer.teamId,
      canAnswer: s.phase === 'ANSWERING' && onDecidingTeam,
      canChoose: s.phase === 'CHOOSING' && onDecidingTeam,
      canCustomize: s.phase === 'LOBBY' && !!viewer.teamId,
      canChooseTeam: s.settings.assign === 'manual' && (s.phase === 'LOBBY' || !viewer.teamId),
      myVote: s.phase === 'ANSWERING' ? (open?.votes.find((vote) => vote.playerId === viewer.id)?.choice ?? null) : null,
      myTarget: s.phase === 'CHOOSING' ? (open?.targetVotes.find((vote) => vote.playerId === viewer.id)?.choice ?? null) : null,
    };
  }
  return view;
}
