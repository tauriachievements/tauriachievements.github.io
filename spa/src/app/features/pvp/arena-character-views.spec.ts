import { describe, expect, it } from 'vitest';
import { ArenaGame } from './arena-character';
import {
  ARENA_HISTORY_PAGE_SIZE,
  arenaCharacterUrlParams,
  classRows,
  compRows,
  defaultArenaBracket,
  formatCompact,
  highlightCards,
  historyPage,
  mapRows,
  ratingChart,
  specRows,
  streakLabel
} from './arena-character-views';

describe('highlightCards', () => {
  const game = (overrides: Partial<ArenaGame>): ArenaGame => ({
    matchId: 1, bracket: '2v2', start: 100, lengthSeconds: 95, mapId: 572, map: 'Ruins of Lordaeron', won: true,
    spec: 267, rating: 1500, ratingChange: 30, mmr: 1500, mmrChange: 5, damage: 12246176, healing: 950400,
    damageTaken: 0, killingBlows: 0, deaths: 0, teammates: [], opponents: [], ...overrides
  });

  it('turns the highlights into labelled cards, in a fixed order, skipping what is missing', () => {
    const gain = game({ ratingChange: 30 });
    const long = game({ lengthSeconds: 612, map: 'Nagrand Arena', start: 200 });

    expect(highlightCards({
      peakRating: { rating: 2580, start: 300 },
      biggestGain: gain,
      upset: { game: gain, margin: 287.4 },
      longest: long,
      mostDamage: gain
    })).toEqual([
      { key: 'peak', label: 'Peak rating', value: '2,580', start: 300 },
      { key: 'gain', label: 'Biggest gain', value: '+30', map: 'Ruins of Lordaeron', start: 100 },
      { key: 'upset', label: 'Biggest upset', value: '+287 MMR', map: 'Ruins of Lordaeron', start: 100 },
      { key: 'longest', label: 'Longest game', value: '10:12', map: 'Nagrand Arena', start: 200 },
      { key: 'damage', label: 'Most damage', value: '12.2M', map: 'Ruins of Lordaeron', start: 100 }
    ]);
    expect(highlightCards({})).toEqual([]);
  });
});

describe('win rate rows', () => {
  it('shows a comp as its specs\' icons, named by spec and class', () => {
    const [row] = compRows([{ specs: [65, 267], games: 4, wins: 3, winRate: 0.75 }]);

    expect(row).toEqual({
      key: '65+267',
      label: 'Holy Paladin + Destruction Warlock',
      icons: [
        { src: expect.stringContaining('spell_holy_holybolt'), title: 'Holy Paladin' },
        { src: expect.stringContaining('.png'), title: 'Destruction Warlock' }
      ],
      games: 4,
      wins: 3,
      winRate: 0.75
    });
  });

  it('shows a class with its icon and colour, a map by name and a spec by its icon', () => {
    expect(classRows([{ classId: 4, games: 3, wins: 2, winRate: 2 / 3 }])[0]).toEqual(expect.objectContaining({
      key: '4', label: 'Rogue', color: '#fff569', icons: [{ src: 'assets/class-icons/4.gif', title: 'Rogue' }]
    }));
    expect(mapRows([{ mapId: 572, map: 'Ruins of Lordaeron', games: 2, wins: 1, winRate: 0.5, averageLengthSeconds: 95 }])[0])
      .toEqual(expect.objectContaining({ key: '572', label: 'Ruins of Lordaeron', icons: [], note: '1:35 average' }));
    expect(specRows([{ spec: 267, games: 2, wins: 1, winRate: 0.5 }])[0]).toEqual(expect.objectContaining({ key: '267', label: 'Destruction' }));
  });
});

describe('defaultArenaBracket', () => {
  it('opens the bracket with more games, 2v2 on a tie', () => {
    expect(defaultArenaBracket({ '2v2': 10, '3v3': 70 })).toBe('3v3');
    expect(defaultArenaBracket({ '2v2': 218, '3v3': 70 })).toBe('2v2');
    expect(defaultArenaBracket({ '2v2': 0, '3v3': 0 })).toBe('2v2');
  });
});

describe('arenaCharacterUrlParams', () => {
  it('leaves the defaults out of the URL', () => {
    expect(arenaCharacterUrlParams({ bracket: '2v2', defaultBracket: '2v2', page: 1 })).toEqual({ bracket: null, page: null });
    expect(arenaCharacterUrlParams({ bracket: '3v3', defaultBracket: '2v2', page: 3 })).toEqual({ bracket: '3v3', page: '3' });
    expect(arenaCharacterUrlParams({ bracket: '2v2', defaultBracket: '3v3', page: 1 })).toEqual({ bracket: '2v2', page: null });
  });
});

describe('formatCompact', () => {
  it('writes big numbers short', () => {
    expect(formatCompact(12246176)).toBe('12.2M');
    expect(formatCompact(950400)).toBe('950K');
    expect(formatCompact(999)).toBe('999');
    expect(formatCompact(0)).toBe('0');
  });
});

describe('streakLabel', () => {
  it('names a run of wins or losses', () => {
    expect(streakLabel({ won: true, length: 3 })).toBe('3 wins');
    expect(streakLabel({ won: false, length: 1 })).toBe('1 loss');
    expect(streakLabel(undefined)).toBe('-');
  });
});

describe('ratingChart', () => {
  const point = (rating: number) => ({ start: 0, rating, change: 0, won: true });

  it('spreads the games evenly and fits the ratings between the lowest and highest', () => {
    expect(ratingChart([point(1500), point(1600), point(1550)])).toEqual({
      polyline: '0,94 50,6 100,50',
      xs: [0, 50, 100],
      ys: [94, 6, 50],
      low: 1500,
      high: 1600
    });
  });

  it('centres a single game and a flat line', () => {
    expect(ratingChart([point(1500)])).toEqual({ polyline: '50,50', xs: [50], ys: [50], low: 1500, high: 1500 });
    expect(ratingChart([point(1500), point(1500)]).ys).toEqual([50, 50]);
    expect(ratingChart([]).polyline).toBe('');
  });
});

describe('historyPage', () => {
  it('shows the newest games first, a page at a time, and keeps the page in range', () => {
    const games = Array.from({ length: 25 }, (_, index) => ({ matchId: index + 1 }));

    expect(ARENA_HISTORY_PAGE_SIZE).toBe(10);
    expect(historyPage(games, 1)).toEqual({ page: 1, pages: 3, games: games.slice(15).reverse() });
    expect(historyPage(games, 3).games.map(game => game.matchId)).toEqual([5, 4, 3, 2, 1]);
    expect(historyPage(games, 9).page).toBe(3);
    expect(historyPage([], 1)).toEqual({ page: 1, pages: 1, games: [] });
  });
});
