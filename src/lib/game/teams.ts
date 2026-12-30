// Who goes where as Teams come and go in the lobby, for every Game Mode with Teams.

type Team = { id: string };
type Member = { teamId: string | null };

/** The fewest and most Teams a game can have. */
export const MIN_TEAMS = 2;
export const MAX_TEAMS = 8;

/** A typed number of Teams, brought within the limits (4 when it isn't a number). */
export const clampTeams = (count: number) => Math.min(MAX_TEAMS, Math.max(MIN_TEAMS, Math.round(count) || 4));

const size = (team: Team, players: Member[]) => players.filter((p) => p.teamId === team.id).length;

/** The Team with the fewest students: the first of those, where the next student goes. */
export function smallestTeam(teams: Team[], players: Member[]): string | null {
  if (!teams.length) return null;
  return teams.reduce((a, b) => (size(b, players) < size(a, players) ? b : a)).id;
}

/** The Team to remove: the one with the fewest students, the newest of those. */
export const teamToRemove = <T extends Team>(teams: T[], players: Member[]): T =>
  teams.reduce((a, b) => (size(b, players) <= size(a, players) ? b : a));

/** Moves just enough students onto a new Team to keep the Teams even: the last to join each of the largest. */
export function fillTeam(team: Team, teams: Team[], players: Member[]): void {
  const share = Math.floor(players.length / teams.length);
  while (size(team, players) < share) {
    const largest = teams.reduce((a, b) => (size(b, players) > size(a, players) ? b : a));
    players.findLast((p) => p.teamId === largest.id)!.teamId = team.id;
  }
}
