import { dateLabel } from '../../shared/date-format';
import { SERVER_TIME_ZONE } from '../../shared/time-format';
import { ArenaPlayer } from './arena-games';
import { RatedBattlegroundMatch, RatedBattlegroundMember, getWinningSide } from './rated-battleground-stats';
import { RosterPlayer } from './rated-bg-picker';

export const RATED_BG_LADDER_FILE = 'rated-bg-ladder.json';
export const RATED_BG_SESSIONS_FILE = 'rated-bg-sessions.json';
export const RATED_BG_SESSIONS_VERSION = 1;

export interface RatedBgSession {
  readonly id: string;
  readonly label: string;
  readonly start: string;
  readonly end: string;
}

export interface RatedBgSessionsFile {
  readonly version: number;
  readonly sessions: readonly RatedBgSession[];
}

export interface RatedBgLadderFile {
  readonly version: number;
  readonly bracket: 'rated-bg';
  readonly seasonStart: string;
  readonly generatedAt: string;
  readonly previousGeneratedAt?: string;
  readonly players: readonly ArenaPlayer[];
}

export interface RatedBgStatisticsRow {
  readonly character: string;
  readonly name: string;
  readonly realm: string;
  readonly classId: number;
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number;
  readonly currentMmr?: number;
  readonly currentRating?: number;
}

export interface RatedBgStatistics {
  readonly matches: number;
  readonly rows: readonly RatedBgStatisticsRow[];
}

export type RatedBgStatisticsSortKey = 'games' | 'wins' | 'losses' | 'winRate' | 'currentMmr' | 'currentRating';
export type RatedBgStatisticsSortDirection = 'asc' | 'desc';

export function formatSessionRange(session: RatedBgSession): string {
  return `${dateLabel(session.start, 'dateTime', SERVER_TIME_ZONE)}–${dateLabel(session.end, 'time', SERVER_TIME_ZONE)}`;
}

export function sortRatedBgStatisticsRows(
  rows: readonly RatedBgStatisticsRow[],
  key: RatedBgStatisticsSortKey,
  direction: RatedBgStatisticsSortDirection
): RatedBgStatisticsRow[] {
  const multiplier = direction === 'asc' ? 1 : -1;
  return [...rows].sort((left, right) => {
    const leftValue = left[key];
    const rightValue = right[key];
    if (leftValue === undefined || rightValue === undefined) {
      if (leftValue === rightValue) {
        return compareCharacter(left, right);
      }
      return leftValue === undefined ? 1 : -1;
    }

    const valueDifference = (leftValue - rightValue) * multiplier;
    if (valueDifference !== 0) {
      return valueDifference;
    }
    if (key === 'games' && left.wins !== right.wins) {
      return (left.wins - right.wins) * multiplier;
    }
    return compareCharacter(left, right);
  });
}

export function readRatedBgSessions(file: RatedBgSessionsFile): RatedBgSession[] {
  if (file.version !== RATED_BG_SESSIONS_VERSION) {
    throw new Error(`The session list is in format ${file.version}, and this page reads format ${RATED_BG_SESSIONS_VERSION}.`);
  }

  const ids = new Set<string>();
  const sessions = file.sessions.map(session => {
    const start = Date.parse(session.start);
    const end = Date.parse(session.end);
    if (!session.id.trim() || !session.label.trim() || !Number.isFinite(start) || !Number.isFinite(end)) {
      throw new Error('Every Rated BG session needs an id, label, start and end.');
    }
    if (ids.has(session.id)) {
      throw new Error(`The Rated BG session id ${session.id} is listed more than once.`);
    }
    if (end <= start) {
      throw new Error(`${session.label} ends before it starts.`);
    }
    ids.add(session.id);
    return session;
  }).sort((left, right) => Date.parse(left.start) - Date.parse(right.start));

  for (let index = 1; index < sessions.length; index++) {
    if (Date.parse(sessions[index]!.start) <= Date.parse(sessions[index - 1]!.end)) {
      throw new Error(`${sessions[index]!.label} overlaps ${sessions[index - 1]!.label}.`);
    }
  }

  return sessions;
}

export function matchesInSession(
  matches: readonly RatedBattlegroundMatch[],
  session: RatedBgSession
): RatedBattlegroundMatch[] {
  const start = Date.parse(session.start) / 1000;
  const end = Date.parse(session.end) / 1000;
  return matches.filter(match => match.starttime >= start && match.starttime <= end);
}

export function matchesInSessions(
  matches: readonly RatedBattlegroundMatch[],
  sessions: readonly RatedBgSession[]
): RatedBattlegroundMatch[] {
  const matchIds = new Set(sessions.flatMap(session => matchesInSession(matches, session).map(match => match.matchid)));
  return matches.filter(match => matchIds.has(match.matchid));
}

export function buildRatedBgStatistics(
  roster: readonly RosterPlayer[],
  ladder: RatedBgLadderFile,
  matches: readonly RatedBattlegroundMatch[],
  sessions: readonly RatedBgSession[]
): RatedBgStatistics {
  const seasonStart = Date.parse(ladder.seasonStart) / 1000;
  const seasonMatches = matches.filter(match => match.starttime >= seasonStart);
  const selectedMatches = matchesInSessions(seasonMatches, sessions);
  const ladderPlayers = new Map(ladder.players.map(player => [characterKey(player.name, player.realm), player]));
  const latestMembers = latestMembersByCharacter(seasonMatches);
  const sessionAppearances = appearancesByCharacter(selectedMatches);
  const characters = new Map<string, RosterPlayer>();

  for (const player of roster) {
    const key = characterKey(player.name, player.realm);
    if (!characters.has(key)) {
      characters.set(key, player);
    }
  }

  const rows = [...characters.entries()].map(([key, player]): RatedBgStatisticsRow => {
    const standing = ladderPlayers.get(key);
    const latest = latestMembers.get(key)?.member;
    const appearances = sessionAppearances.get(key) ?? [];
    const games = appearances.length;
    const wins = appearances.filter(appearance => appearance.member.side === getWinningSide(appearance.match)).length;
    const currentMmr = latest && latest.mmr_rating > 0
      ? latest.mmr_rating + latest.mmr_rating_change
      : undefined;
    const matchRating = latest && latest.personal_rating > 0
      ? latest.personal_rating + latest.personal_rating_change
      : undefined;

    return {
      character: player.character,
      name: player.name,
      realm: player.realm,
      classId: player.classId || standing?.class || latest?.['character-minimal-data'].class || 0,
      games,
      wins,
      losses: games - wins,
      winRate: games ? wins / games : 0,
      currentMmr,
      currentRating: standing?.rating ?? matchRating
    };
  });

  return { matches: selectedMatches.length, rows: sortRatedBgStatisticsRows(rows, 'games', 'desc') };
}

interface RatedBgAppearance {
  readonly match: RatedBattlegroundMatch;
  readonly member: RatedBattlegroundMember;
}

function latestMembersByCharacter(matches: readonly RatedBattlegroundMatch[]): Map<string, RatedBgAppearance> {
  const latest = new Map<string, RatedBgAppearance>();
  for (const match of matches) {
    for (const member of match.members) {
      const key = memberKey(member);
      const previous = latest.get(key);
      if (!previous || match.starttime > previous.match.starttime
        || match.starttime === previous.match.starttime && match.matchid > previous.match.matchid) {
        latest.set(key, { match, member });
      }
    }
  }
  return latest;
}

function appearancesByCharacter(matches: readonly RatedBattlegroundMatch[]): Map<string, RatedBgAppearance[]> {
  const appearances = new Map<string, RatedBgAppearance[]>();
  for (const match of matches) {
    for (const member of match.members) {
      const key = memberKey(member);
      appearances.set(key, [...appearances.get(key) ?? [], { match, member }]);
    }
  }
  return appearances;
}

function memberKey(member: RatedBattlegroundMember): string {
  return characterKey(member['character-minimal-data'].charname, member.realmName);
}

function characterKey(name: string, realm: string): string {
  return `${name.trim().toLocaleLowerCase('en-US')}@${realmKey(realm)}`;
}

function compareCharacter(left: RatedBgStatisticsRow, right: RatedBgStatisticsRow): number {
  return left.name.localeCompare(right.name) || left.realm.localeCompare(right.realm);
}

function realmKey(realm: string): string {
  const normalized = realm.trim().toLocaleLowerCase('en-US');
  if (normalized.includes('evermoon')) {
    return 'evermoon';
  }
  if (normalized.includes('tauri')) {
    return 'tauri';
  }
  if (normalized === 'wod' || normalized.includes('warriors of darkness')) {
    return 'wod';
  }
  return normalized;
}
