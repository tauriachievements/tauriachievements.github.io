import { describe, expect, it } from 'vitest';
import { ArenaGame, ArenaPerson, ArenaSlot } from './arena-character';
import {
  activityGrid,
  arenaHighlights,
  arenaPerformance,
  arenaRecord,
  arenaStreaks,
  classMatchups,
  compMatchups,
  enemyComps,
  favouriteTarget,
  mapStats,
  nemesis,
  opponentStats,
  ownComps,
  partnerStats,
  ratingHistory,
  specStats,
  teamStats
} from './arena-character-stats';

function person(name: string, classId = 1, realm = 'Evermoon'): ArenaPerson {
  return { name, realm, classId, race: 1, gender: 0, faction: 0, guild: '' };
}

function slot(who: ArenaPerson, spec: number, mmr = 1500, extra: Partial<ArenaSlot> = {}): ArenaSlot {
  return { person: who, spec, mmr, damage: 0, healing: 0, killingBlows: 0, ...extra };
}

let nextMatchId = 1;

function game(overrides: Partial<ArenaGame> = {}): ArenaGame {
  return {
    matchId: nextMatchId++,
    bracket: '2v2',
    start: 0,
    lengthSeconds: 120,
    mapId: 572,
    map: 'Ruins of Lordaeron',
    won: true,
    spec: 267,
    rating: 1500,
    ratingChange: 10,
    mmr: 1500,
    mmrChange: 5,
    damage: 1000,
    healing: 500,
    damageTaken: 800,
    killingBlows: 1,
    deaths: 0,
    teammates: [],
    opponents: [],
    ...overrides
  };
}

const partner = person('Partner', 2);
const other = person('Other', 5);
const foe = person('Foe', 1, 'Tauri');
const rogue = person('Rogue', 4);
const nameless = person('', 0);

describe('arenaRecord', () => {
  it('counts wins, losses, the net rating change and the average length', () => {
    const record = arenaRecord([
      game({ won: true, ratingChange: 15, lengthSeconds: 100 }),
      game({ won: false, ratingChange: -12, lengthSeconds: 200 }),
      game({ won: true, ratingChange: 9, lengthSeconds: 300 })
    ]);

    expect(record).toEqual({ games: 3, wins: 2, losses: 1, winRate: 2 / 3, ratingChange: 12, averageLengthSeconds: 200 });
  });

  it('reads an empty list as no games', () => {
    expect(arenaRecord([])).toEqual({ games: 0, wins: 0, losses: 0, winRate: 0, ratingChange: 0, averageLengthSeconds: 0 });
  });
});

describe('ratingHistory', () => {
  it('gives the rating after each game, oldest first', () => {
    expect(ratingHistory([
      game({ start: 10, rating: 1500, ratingChange: 15, won: true }),
      game({ start: 20, rating: 1515, ratingChange: -12, won: false })
    ])).toEqual([
      { start: 10, rating: 1515, change: 15, won: true },
      { start: 20, rating: 1503, change: -12, won: false }
    ]);
  });
});

describe('arenaStreaks', () => {
  it('finds the longest runs of wins and losses and the run still going', () => {
    const results = [true, true, false, true, true, true, false, false];
    const streaks = arenaStreaks(results.map(won => game({ won })));

    expect(streaks).toEqual({ longestWin: 3, longestLoss: 2, current: { won: false, length: 2 } });
  });

  it('has no current run without games', () => {
    expect(arenaStreaks([])).toEqual({ longestWin: 0, longestLoss: 0, current: undefined });
  });
});

describe('partners and opponents', () => {
  const games = [
    game({ start: 1, won: true, ratingChange: 10, teammates: [slot(partner, 65)], opponents: [slot(foe, 71), slot(rogue, 259)] }),
    game({ start: 2, won: false, ratingChange: -8, teammates: [slot(partner, 66)], opponents: [slot(foe, 71), slot(rogue, 259)] }),
    game({ start: 3, won: false, ratingChange: -9, teammates: [slot(partner, 66)], opponents: [slot(foe, 71), slot(nameless, 0)] }),
    game({ start: 4, won: true, ratingChange: 12, teammates: [slot(other, 256)], opponents: [slot(rogue, 259), slot(nameless, 0)] }),
    game({ start: 5, won: true, ratingChange: 11, teammates: [slot(nameless, 0)], opponents: [slot(rogue, 259), slot(foe, 71)] })
  ];

  it('ranks partners by games together, then wins, leaving nameless players out', () => {
    const partners = partnerStats(games);

    expect(partners.map(stat => stat.person.name)).toEqual(['Partner', 'Other']);
    expect(partners[0]).toEqual({ person: partner, games: 3, wins: 1, losses: 2, winRate: 1 / 3, ratingChange: -7, lastPlayed: 3, spec: 66 });
  });

  it('ranks opponents by games against them, then losses, then name', () => {
    const opponents = opponentStats(games);

    expect(opponents.map(stat => [stat.person.name, stat.games, stat.wins, stat.losses])).toEqual([
      ['Foe', 4, 2, 2],
      ['Rogue', 4, 3, 1]
    ]);
  });

  it('names the nemesis and the favourite target among opponents met at least three times', () => {
    const opponents = opponentStats(games);

    expect(nemesis(opponents)?.person.name).toBe('Foe');
    expect(favouriteTarget(opponents)?.person.name).toBe('Rogue');
    expect(nemesis(opponents, 5)).toBeUndefined();
    expect(favouriteTarget(opponentStats([game({ won: false, opponents: [slot(foe, 71)] })]), 1)).toBeUndefined();
  });

  it('counts 3v3 teams by the two partners together', () => {
    const third = person('Third', 11);
    const teams = teamStats([
      game({ bracket: '3v3', won: true, teammates: [slot(partner, 65), slot(third, 105)] }),
      game({ bracket: '3v3', won: false, teammates: [slot(third, 105), slot(partner, 65)] }),
      game({ bracket: '3v3', won: true, teammates: [slot(partner, 65), slot(other, 256)] }),
      game({ bracket: '3v3', won: true, teammates: [slot(partner, 65), slot(nameless, 0)] })
    ]);

    expect(teams.map(team => [team.people.map(member => member.name), team.games, team.wins])).toEqual([
      [['Partner', 'Third'], 2, 1],
      [['Other', 'Partner'], 1, 1]
    ]);
  });
});

describe('comps and matchups', () => {
  const games = [
    game({ spec: 267, won: true, teammates: [slot(partner, 65)], opponents: [slot(foe, 71), slot(rogue, 259)] }),
    game({ spec: 267, won: false, teammates: [slot(partner, 65)], opponents: [slot(rogue, 259), slot(foe, 71)] }),
    game({ spec: 267, won: true, teammates: [slot(other, 256)], opponents: [slot(foe, 71), slot(person('Mage', 8), 63)] }),
    game({ spec: 267, won: true, teammates: [slot(partner, 0)], opponents: [slot(foe, 0), slot(rogue, 259)] })
  ];

  it('groups your comps and the enemy comps by their specs, whatever their order', () => {
    expect(ownComps(games)).toEqual([
      { specs: [65, 267], games: 2, wins: 1, winRate: 0.5 },
      { specs: [256, 267], games: 1, wins: 1, winRate: 1 }
    ]);
    expect(enemyComps(games)).toEqual([
      { specs: [71, 259], games: 2, wins: 1, winRate: 0.5 },
      { specs: [63, 71], games: 1, wins: 1, winRate: 1 }
    ]);
  });

  it('counts each enemy class once per game', () => {
    const doubleWarrior = game({ won: false, opponents: [slot(foe, 71), slot(person('Twin', 1), 72)] });

    expect(classMatchups([...games, doubleWarrior])).toEqual([
      { classId: 1, games: 5, wins: 3, winRate: 0.6 },
      { classId: 4, games: 3, wins: 2, winRate: 2 / 3 },
      { classId: 8, games: 1, wins: 1, winRate: 1 }
    ]);
  });
});

describe('compMatchups', () => {
  const frostDk = 251;
  const restoDruid = 105;
  const discPriest = 256;
  const druid = person('Druid', 11);
  const priest = person('Priest', 5);
  const games = [
    game({
      spec: frostDk, won: true, lengthSeconds: 100, damage: 1000, healing: 0, killingBlows: 2,
      teammates: [slot(druid, restoDruid, 1500, { damage: 200, healing: 900 })],
      opponents: [slot(foe, 71, 1500, { damage: 500 }), slot(rogue, 259, 1500, { damage: 400, healing: 100 })]
    }),
    game({
      spec: frostDk, won: false, lengthSeconds: 300, damage: 600, healing: 0, killingBlows: 0,
      teammates: [slot(druid, restoDruid, 1500, { damage: 100, healing: 1200 })],
      opponents: [slot(rogue, 259, 1500, { damage: 900, killingBlows: 1 }), slot(foe, 71, 1500, { damage: 800, killingBlows: 1 })]
    }),
    game({
      spec: frostDk, won: true, lengthSeconds: 140, damage: 1400, healing: 0, killingBlows: 1,
      teammates: [slot(druid, restoDruid, 1500, { damage: 100, healing: 500, killingBlows: 1 })],
      opponents: [slot(person('Mage', 8), 63, 1500, { damage: 700 }), slot(priest, discPriest, 1500, { damage: 300, healing: 1500 })]
    }),
    game({
      spec: frostDk, won: true, lengthSeconds: 200, damage: 800, healing: 0, killingBlows: 1,
      teammates: [slot(priest, discPriest, 1500, { damage: 100, healing: 700 })],
      opponents: [slot(foe, 71), slot(rogue, 259)]
    }),
    game({
      spec: frostDk, won: false, teammates: [slot(druid, restoDruid)], opponents: [slot(foe, 0), slot(rogue, 259)]
    })
  ];

  it('splits each of your comps by the enemy comps it met, with what decided the games', () => {
    const [frostDruid, frostDisc] = compMatchups(games);

    expect(frostDruid).toEqual(expect.objectContaining({
      specs: [restoDruid, frostDk], games: 3, wins: 2, winRate: 2 / 3,
      averageWinSeconds: 120, averageLossSeconds: 300,
      killingBlows: [{ spec: frostDk, share: 0.75 }, { spec: restoDruid, share: 0.25 }]
    }));
    expect(frostDruid.matchups).toEqual([
      {
        specs: [71, 259], games: 2, wins: 1, winRate: 0.5, averageWinSeconds: 100, averageLossSeconds: 300,
        averageDamage: 950, averageEnemyDamage: 1300, averageHealing: 1050, averageEnemyHealing: 50
      },
      {
        specs: [63, discPriest], games: 1, wins: 1, winRate: 1, averageWinSeconds: 140, averageLossSeconds: undefined,
        averageDamage: 1500, averageEnemyDamage: 1000, averageHealing: 500, averageEnemyHealing: 1500
      }
    ]);
    expect(frostDisc).toEqual(expect.objectContaining({ specs: [frostDk, discPriest], games: 1, averageLossSeconds: undefined }));
  });

  it('leaves out games where a spec on either side is unknown', () => {
    expect(compMatchups(games).reduce((total, group) => total + group.games, 0)).toBe(4);
  });

  it('gives no killing blow shares when nobody on the team landed one', () => {
    const [group] = compMatchups([game({ spec: frostDk, killingBlows: 0, teammates: [slot(druid, restoDruid)], opponents: [slot(foe, 71)] })]);

    expect(group.killingBlows).toEqual([]);
  });

  it('picks the best matchup among those won at least half the time, and the worst among the rest, from 3 games up', () => {
    const versus = (opponentSpec: number, won: boolean) =>
      game({ spec: frostDk, won, teammates: [slot(druid, restoDruid)], opponents: [slot(foe, opponentSpec), slot(rogue, 259)] });
    const [group] = compMatchups([
      versus(71, true), versus(71, true), versus(71, false),
      versus(72, true), versus(72, true), versus(72, true), versus(72, false),
      versus(73, false), versus(73, false), versus(73, true),
      versus(70, true), versus(70, true)
    ]);

    expect(group.best?.specs).toEqual([72, 259]);
    expect(group.worst?.specs).toEqual([73, 259]);
    expect(compMatchups([versus(71, true), versus(71, true), versus(71, true)])[0].worst).toBeUndefined();
  });
});

describe('mapStats', () => {
  it('counts games, wins and the average length on each map, most played first', () => {
    expect(mapStats([
      game({ mapId: 1, map: 'Nagrand Arena', won: true, lengthSeconds: 100 }),
      game({ mapId: 2, map: 'Dalaran Sewers', won: false, lengthSeconds: 300 }),
      game({ mapId: 2, map: 'Dalaran Sewers', won: true, lengthSeconds: 100 })
    ])).toEqual([
      { mapId: 2, map: 'Dalaran Sewers', games: 2, wins: 1, winRate: 0.5, averageLengthSeconds: 200 },
      { mapId: 1, map: 'Nagrand Arena', games: 1, wins: 1, winRate: 1, averageLengthSeconds: 100 }
    ]);
  });
});

describe('activityGrid', () => {
  it('counts games per weekday, Monday first, and hour in the given time zone', () => {
    const thursdayMidnightUtc = 0;
    const mondayNineUtc = Date.UTC(2026, 10, 2, 9, 30) / 1000;
    const grid = activityGrid([
      game({ start: thursdayMidnightUtc }),
      game({ start: mondayNineUtc }),
      game({ start: mondayNineUtc + 60 })
    ], 'UTC');

    expect(grid.cells[3][0]).toBe(1);
    expect(grid.cells[0][9]).toBe(2);
    expect(grid.cells.flat().reduce((sum, count) => sum + count, 0)).toBe(3);
    expect(grid).toEqual(expect.objectContaining({ max: 2, busiestDay: 0, busiestHour: 9 }));
  });

  it('moves a game to the reader\'s own day and hour', () => {
    const grid = activityGrid([game({ start: Date.UTC(2026, 10, 1, 23, 30) / 1000 })], 'Europe/Budapest');

    expect(grid.cells[0][0]).toBe(1);
  });
});

describe('arenaPerformance and specStats', () => {
  const games = [
    game({ spec: 267, won: true, damage: 1000, healing: 300, damageTaken: 900, killingBlows: 2, deaths: 0 }),
    game({ spec: 267, won: false, damage: 3000, healing: 100, damageTaken: 1100, killingBlows: 0, deaths: 1 }),
    game({ spec: 265, won: true, damage: 2000, healing: 200, damageTaken: 1000, killingBlows: 1, deaths: 0 })
  ];

  it('averages damage, healing and damage taken per game', () => {
    expect(arenaPerformance(games)).toEqual({
      averageDamage: 2000,
      averageHealing: 200,
      averageDamageTaken: 1000,
      killingBlows: 3,
      killingBlowsPerGame: 1,
      deathsPerGame: 1 / 3,
      deathlessShare: 2 / 3
    });
  });

  it('counts each spec played, most played first, leaving out games with no spec recorded', () => {
    expect(specStats([...games, game({ spec: 0 })])).toEqual([
      { spec: 267, games: 2, wins: 1, winRate: 0.5 },
      { spec: 265, games: 1, wins: 1, winRate: 1 }
    ]);
  });
});

describe('arenaHighlights', () => {
  it('picks the biggest swings, the biggest upset and the extremes', () => {
    const gain = game({ start: 1, won: true, ratingChange: 30, lengthSeconds: 90, damage: 100 });
    const drop = game({ start: 2, won: false, ratingChange: -25, lengthSeconds: 600, healing: 9000 });
    const upset = game({
      start: 3, won: true, ratingChange: 20, lengthSeconds: 200, damage: 5000, mmr: 1500,
      teammates: [slot(partner, 65, 1600)], opponents: [slot(foe, 71, 1800), slot(rogue, 259, 1900)]
    });
    const fairWin = game({
      start: 4, won: true, ratingChange: 5, lengthSeconds: 150, rating: 1600, mmr: 1900,
      teammates: [slot(partner, 65, 1900)], opponents: [slot(foe, 71, 1700), slot(rogue, 259, 1700)]
    });

    const leaverWin = game({ start: 5, won: true, ratingChange: 3, lengthSeconds: 5 });

    const highlights = arenaHighlights([gain, drop, upset, fairWin, leaverWin]);

    expect(highlights.biggestGain).toBe(gain);
    expect(highlights.biggestDrop).toBe(drop);
    expect(highlights.upset).toEqual({ game: upset, margin: 300 });
    expect(highlights.longest).toBe(drop);
    expect(highlights.quickestWin).toBe(gain);
    expect(highlights.mostDamage).toBe(upset);
    expect(highlights.mostHealing).toBe(drop);
    expect(highlights.peakRating).toEqual({ rating: 1605, start: 4 });
  });

  it('has no upset without a win against a stronger team', () => {
    expect(arenaHighlights([game({ won: true, mmr: 2000, opponents: [slot(foe, 71, 1500)] })]).upset).toBeUndefined();
    expect(arenaHighlights([])).toEqual({});
  });
});
