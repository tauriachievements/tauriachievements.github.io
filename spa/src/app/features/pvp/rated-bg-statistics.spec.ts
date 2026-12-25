import { describe, expect, it } from 'vitest';
import { ArenaPlayer } from './arena-games';
import { match, member } from './rated-battleground-stats.fixture';
import { entry, roster } from './rated-bg-picker.fixture';
import { rosterPlayers } from './rated-bg-picker';
import {
  RatedBgLadderFile,
  RatedBgSession,
  RatedBgStatisticsRow,
  buildRatedBgStatistics,
  formatSessionRange,
  matchesInSession,
  matchesInSessions,
  readRatedBgSessions,
  sortRatedBgStatisticsRows
} from './rated-bg-statistics';

const SESSION: RatedBgSession = {
  id: 'session-1',
  label: 'Session 1',
  start: '2026-11-26T18:30:00+01:00',
  end: '2026-11-26T21:00:00+01:00'
};

describe('formatSessionRange', () => {
  it('writes the day once, then the start and end on the server clock', () => {
    expect(formatSessionRange(SESSION)).toBe('26 Nov 2026, 18:30–21:00');
  });
});

describe('readRatedBgSessions', () => {
  it('reads ordered non-overlapping session windows', () => {
    const later = {
      id: 'session-2', label: 'Session 2',
      start: '2026-11-27T18:40:00+01:00', end: '2026-11-27T19:40:00+01:00'
    };

    expect(readRatedBgSessions({ version: 1, sessions: [later, SESSION] })).toEqual([SESSION, later]);
  });

  it('rejects an unknown version, invalid range, duplicate id or overlap', () => {
    expect(() => readRatedBgSessions({ version: 2, sessions: [SESSION] })).toThrow(/format 2/);
    expect(() => readRatedBgSessions({
      version: 1,
      sessions: [{ ...SESSION, end: SESSION.start }]
    })).toThrow(/ends before it starts/);
    expect(() => readRatedBgSessions({ version: 1, sessions: [SESSION, SESSION] })).toThrow(/id session-1/);
    expect(() => readRatedBgSessions({
      version: 1,
      sessions: [SESSION, { ...SESSION, id: 'session-2', start: '2026-11-26T20:00:00+01:00' }]
    })).toThrow(/overlaps/);
  });
});

describe('matchesInSession', () => {
  it('includes match starts at both ends of the configured range', () => {
    const start = Date.parse(SESSION.start) / 1000;
    const end = Date.parse(SESSION.end) / 1000;
    const matches = [
      match({ matchid: 1, starttime: start - 1 }),
      match({ matchid: 2, starttime: start }),
      match({ matchid: 3, starttime: end }),
      match({ matchid: 4, starttime: end + 1 })
    ];

    expect(matchesInSession(matches, SESSION).map(item => item.matchid)).toEqual([2, 3]);
  });

  it('counts a match only once across configured sessions', () => {
    const matchInFirst = match({ matchid: 1, starttime: Date.parse(SESSION.start) / 1000 });
    const second = {
      id: 'session-2', label: 'Session 2',
      start: '2026-11-27T18:40:00+01:00', end: '2026-11-27T19:40:00+01:00'
    };

    expect(matchesInSessions([matchInFirst], [SESSION, second])).toEqual([matchInFirst]);
  });
});

describe('buildRatedBgStatistics', () => {
  it('lists each roster character once with games from every session, the ladder rating and current MMR', () => {
    const players = rosterPlayers(roster([
      entry('Alpha', { spec: 'Arms' }),
      entry('Alpha', { spec: 'Fury' }),
      entry('Bravo', { class: 2, spec: 'Holy' })
    ]));
    const later = {
      id: 'session-2', label: 'Session 2',
      start: '2026-11-27T18:40:00+01:00', end: '2026-11-27T19:40:00+01:00'
    };
    const firstSessionWin = match({
      matchid: 1,
      starttime: Date.parse('2026-11-26T19:00:00+01:00') / 1000,
      winner: 1,
      members: [ratedMember('Alpha', { side: 0 })]
    });
    const secondSessionLoss = match({
      matchid: 2,
      starttime: Date.parse('2026-11-27T19:00:00+01:00') / 1000,
      winner: 0,
      members: [ratedMember('Alpha', { side: 0 })]
    });
    const outsideEverySession = match({
      matchid: 3,
      starttime: Date.parse('2026-12-01T20:00:00+01:00') / 1000,
      winner: 1,
      members: [ratedMember('Alpha', { side: 0, mmr_rating: 1500, mmr_rating_change: 25 })]
    });

    const statistics = buildRatedBgStatistics(
      players,
      ladder([ladderPlayer('Alpha')]),
      [firstSessionWin, secondSessionLoss, outsideEverySession],
      [SESSION, later]
    );

    expect(statistics.matches).toBe(2);
    expect(statistics.rows).toEqual([
      expect.objectContaining({ name: 'Alpha', games: 2, wins: 1, losses: 1, winRate: 0.5, currentRating: 1400, currentMmr: 1525 }),
      expect.objectContaining({ name: 'Bravo', games: 0, wins: 0, losses: 0, winRate: 0, currentRating: undefined, currentMmr: undefined })
    ]);
  });

  it('uses only the selected session for games, wins, losses and match count while keeping current ratings', () => {
    const players = rosterPlayers(roster([entry('Alpha'), entry('Bravo', { class: 2, spec: 'Holy' })]));
    const insideWin = match({
      matchid: 1,
      starttime: Date.parse('2026-11-26T18:45:00+01:00') / 1000,
      winner: 1,
      members: [ratedMember('Alpha', { side: 0 }), ratedMember('Bravo', { guid: 2, side: 1 })]
    });
    const insideLoss = match({
      matchid: 2,
      starttime: Date.parse('2026-11-26T20:00:00+01:00') / 1000,
      winner: 0,
      members: [ratedMember('Alpha', { side: 0 })]
    });
    const outside = match({
      matchid: 3,
      starttime: Date.parse('2026-11-27T18:45:00+01:00') / 1000,
      members: [ratedMember('Alpha')]
    });

    const statistics = buildRatedBgStatistics(
      players,
      ladder([ladderPlayer('Alpha'), ladderPlayer('Bravo', { guid: 2 })]),
      [insideWin, insideLoss, outside],
      [SESSION]
    );

    expect(statistics.matches).toBe(2);
    expect(statistics.rows.map(row => [row.name, row.games, row.wins, row.losses, row.winRate])).toEqual([
      ['Alpha', 2, 1, 1, 0.5],
      ['Bravo', 1, 0, 1, 0]
    ]);
  });
});

describe('sortRatedBgStatisticsRows', () => {
  const rows: RatedBgStatisticsRow[] = [
    statisticsRow('Alpha', { games: 2, wins: 1, losses: 1, winRate: 0.5, currentMmr: 1400, currentRating: 1200 }),
    statisticsRow('Bravo', { games: 4, wins: 2, losses: 2, winRate: 0.5, currentRating: 1300 }),
    statisticsRow('Charlie', { games: 3, wins: 3, losses: 0, winRate: 1, currentMmr: 1500 })
  ];

  it('sorts every numeric column ascending and descending without moving missing values above real ones', () => {
    expect(sortedNames('games', 'asc')).toEqual(['Alpha', 'Charlie', 'Bravo']);
    expect(sortedNames('games', 'desc')).toEqual(['Bravo', 'Charlie', 'Alpha']);
    expect(sortedNames('wins', 'asc')).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(sortedNames('wins', 'desc')).toEqual(['Charlie', 'Bravo', 'Alpha']);
    expect(sortedNames('losses', 'asc')).toEqual(['Charlie', 'Alpha', 'Bravo']);
    expect(sortedNames('losses', 'desc')).toEqual(['Bravo', 'Alpha', 'Charlie']);
    expect(sortedNames('winRate', 'asc')).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(sortedNames('winRate', 'desc')).toEqual(['Charlie', 'Alpha', 'Bravo']);
    expect(sortedNames('currentMmr', 'asc')).toEqual(['Alpha', 'Charlie', 'Bravo']);
    expect(sortedNames('currentMmr', 'desc')).toEqual(['Charlie', 'Alpha', 'Bravo']);
    expect(sortedNames('currentRating', 'asc')).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(sortedNames('currentRating', 'desc')).toEqual(['Bravo', 'Alpha', 'Charlie']);
    expect(rows.map(row => row.name)).toEqual(['Alpha', 'Bravo', 'Charlie']);
  });

  function sortedNames(
    key: Parameters<typeof sortRatedBgStatisticsRows>[1],
    direction: Parameters<typeof sortRatedBgStatisticsRows>[2]
  ): string[] {
    return sortRatedBgStatisticsRows(rows, key, direction).map(row => row.name);
  }
});

function ratedMember(name: string, overrides: Partial<ReturnType<typeof member>> = {}): ReturnType<typeof member> {
  const base = member();
  return {
    ...base,
    ...overrides,
    'character-minimal-data': { ...base['character-minimal-data'], charname: name }
  };
}

function ladder(players: ArenaPlayer[]): RatedBgLadderFile {
  return {
    version: 2,
    bracket: 'rated-bg',
    seasonStart: '2026-09-16T00:00:00+02:00',
    generatedAt: '2026-12-02T12:00:00Z',
    players
  };
}

function ladderPlayer(name: string, overrides: Partial<ArenaPlayer> = {}): ArenaPlayer {
  return {
    guid: 1,
    realm: 'Evermoon',
    name,
    class: 1,
    race: 1,
    gender: 0,
    faction: 0,
    guild: 'Guild',
    spec: 71,
    games: 15,
    wins: 9,
    weekGames: 0,
    weekWins: 0,
    rating: 1400,
    peakRating: 1450,
    weekPeakRating: 0,
    ...overrides
  };
}

function statisticsRow(name: string, overrides: Partial<RatedBgStatisticsRow>): RatedBgStatisticsRow {
  return {
    character: `${name}-Evermoon`,
    name,
    realm: 'Evermoon',
    classId: 1,
    games: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    ...overrides
  };
}
