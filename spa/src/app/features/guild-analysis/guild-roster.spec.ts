import { describe, expect, it } from 'vitest';
import { RoleFilter } from '../../game/wow';
import { GuildAnalysisPlayer } from './guild-analysis';
import {
  RosterFilters,
  countClasses,
  countRaces,
  defaultSortDirection,
  genderSplit,
  guildRankNames,
  guildRankOrder,
  isSortColumn,
  legendaryTooltipHtml,
  parseGuildTimestamp,
  rosterRows,
  timeZoneLabelOf,
  timeZoneOffset
} from './guild-roster';

function player(name: string, overrides: Partial<GuildAnalysisPlayer> = {}): GuildAnalysisPlayer {
  return {
    name,
    race: 1,
    gender: 0,
    class: 1,
    playedTime: 0,
    achievementPoints: 0,
    artifactRelics: 0,
    artifactTraits: 0,
    itemLevel: 900,
    ...overrides
  };
}

const allPlayers: RosterFilters = { classId: null, guildRank: '' };

describe('sorting choices', () => {
  it('knows the sortable columns and sorts names and ranks A to Z, numbers high to low', () => {
    expect(isSortColumn('itemLevel')).toBe(true);
    expect(isSortColumn('mythicPlusScore')).toBe(true);
    expect(isSortColumn('raidScore')).toBe(true);
    expect(isSortColumn('playedTime')).toBe(false);
    expect(defaultSortDirection('name')).toBe('asc');
    expect(defaultSortDirection('guildRankName')).toBe('asc');
    expect(defaultSortDirection('artifactTraits')).toBe('desc');
    expect(defaultSortDirection('raidScore')).toBe('desc');
  });
});

describe('countClasses', () => {
  it('counts each class against the largest, most first', () => {
    const counts = countClasses([
      player('A', { class: 8 }),
      player('B', { class: 8 }),
      player('C', { class: 1 }),
      player('D', { class: 99 })
    ]);

    expect(counts).toEqual([
      { id: 8, name: 'Mage', count: 2, percentage: 100 },
      { id: 1, name: 'Warrior', count: 1, percentage: 50 }
    ]);
  });
});

describe('genderSplit', () => {
  it('counts the women and men, with whole percentages that add up to 100', () => {
    expect(genderSplit([player('A', { gender: 1 }), player('B', { gender: 1 }), player('C', { gender: 0 })]))
      .toEqual({ female: 2, male: 1, femalePercentage: 67, malePercentage: 33 });
  });

  it('is empty for an empty roster', () => {
    expect(genderSplit([])).toEqual({ female: 0, male: 0, femalePercentage: 0, malePercentage: 0 });
  });
});

describe('countRaces', () => {
  it('counts each race against the largest, most first, split by gender, with the icon of its more common gender', () => {
    const races = countRaces([
      player('A', { race: 10, gender: 1 }),
      player('B', { race: 10, gender: 1 }),
      player('C', { race: 10, gender: 0 }),
      player('D', { race: 10, gender: 1 }),
      player('E', { race: 2, gender: 0 }),
      player('F', { race: 99, gender: 0 })
    ]);

    expect(races).toEqual([
      { race: 10, name: 'Blood Elf', gender: 1, count: 4, percentage: 100, female: 3, male: 1, femalePercentage: 75, malePercentage: 25 },
      { race: 2, name: 'Orc', gender: 0, count: 1, percentage: 25, female: 0, male: 1, femalePercentage: 0, malePercentage: 100 }
    ]);
  });

  it('puts every Pandaren in one row and orders equal counts by name', () => {
    const races = countRaces([
      player('A', { race: 26 }),
      player('B', { race: 24 }),
      player('C', { race: 8 }),
      player('D', { race: 8 }),
      player('E', { race: 5 })
    ]);

    expect(races.map(({ name, count }) => [name, count])).toEqual([['Pandaren', 2], ['Troll', 2], ['Undead', 1]]);
  });
});

describe('guildRankNames', () => {
  it('follows the exported rank order, in the roster\'s spelling, then adds unlisted ranks A to Z', () => {
    const players = [player('A', { guildRankName: 'raider' }), player('B', { guildRankName: 'Zealot' }), player('C', { guildRankName: 'Alt' })];

    expect(guildRankNames(players, [{ order: 1, name: 'Raider' }, { order: 0, name: 'Guild Master' }]))
      .toEqual(['Guild Master', 'raider', 'Alt', 'Zealot']);
  });

  it('falls back to the usual rank order when the export has none', () => {
    const players = ['Trial', 'Banker', 'Officer', 'Guild Master'].map(rank => player(rank, { guildRankName: rank }));

    expect(guildRankNames(players, [])).toEqual(['Guild Master', 'Officer', 'Trial', 'Banker']);
  });
});

describe('rosterRows', () => {
  const roster = [
    player('Bob', { class: 8, specialization: 'Fire', artifactTraits: 40, guildRankName: 'Raider', artifactKnowledge: null }),
    player('Ann', { class: 1, specialization: 'Protection', artifactTraits: 40, guildRankName: 'Officer', artifactKnowledge: 25 }),
    player('Cid', { class: 8, specialization: 'Frost', artifactTraits: 52, guildRankName: 'raider', artifactKnowledge: 20 })
  ];
  const order = guildRankOrder([]);
  const names = (rows: GuildAnalysisPlayer[]) => rows.map(row => row.name);

  it('sorts by the column, breaking ties by name and putting missing values last', () => {
    expect(names(rosterRows(roster, allPlayers, 'artifactTraits', 'desc', order))).toEqual(['Cid', 'Ann', 'Bob']);
    expect(names(rosterRows(roster, allPlayers, 'artifactKnowledge', 'asc', order))).toEqual(['Cid', 'Ann', 'Bob']);
    expect(names(rosterRows(roster, allPlayers, 'guildRankName', 'asc', order))).toEqual(['Ann', 'Bob', 'Cid']);
  });

  it('filters by class, rank ignoring case, and role', () => {
    expect(names(rosterRows(roster, { ...allPlayers, classId: 8 }, 'name', 'asc', order))).toEqual(['Bob', 'Cid']);
    expect(names(rosterRows(roster, { ...allPlayers, guildRank: 'RAIDER' }, 'name', 'asc', order))).toEqual(['Bob', 'Cid']);
    expect(names(rosterRows(roster, { ...allPlayers, role: 'tank' }, 'name', 'asc', order))).toEqual(['Ann']);
  });

  it('finds members by any part of their name, ignoring case and accents, within the other filters', () => {
    const accented = [player('Sósa', { class: 8 }), player('Masosa', { class: 1 }), player('Bob', { class: 8 })];
    const found = (filters: Partial<RosterFilters>) => names(rosterRows(accented, { ...allPlayers, ...filters }, 'name', 'asc', order));

    expect(found({ query: ' SOSA ' })).toEqual(['Masosa', 'Sósa']);
    expect(found({ query: 'sosa', classId: 8 })).toEqual(['Sósa']);
    expect(found({ query: '  ' })).toEqual(['Bob', 'Masosa', 'Sósa']);
  });

  it('sorts by either score and keeps members without one last', () => {
    const scored = [
      { ...player('None') },
      { ...player('Keys'), mythicPlus: { score: 1200, color: '' }, raid: { score: 2000, color: '', role: 'DPS' } },
      { ...player('Raider'), mythicPlus: { score: 900.5, color: '' }, raid: { score: 6000, color: '', role: 'DPS' } }
    ];
    const sorted = (column: 'mythicPlusScore' | 'raidScore', direction: 'asc' | 'desc') =>
      names(rosterRows(scored, allPlayers, column, direction, order));

    expect(sorted('mythicPlusScore', 'desc')).toEqual(['Keys', 'Raider', 'None']);
    expect(sorted('mythicPlusScore', 'asc')).toEqual(['Raider', 'Keys', 'None']);
    expect(sorted('raidScore', 'desc')).toEqual(['Raider', 'Keys', 'None']);
    expect(sorted('raidScore', 'asc')).toEqual(['Keys', 'Raider', 'None']);
  });

  it('reads the role from the class and specialization, melee or ranged for a damage spec', () => {
    const mixed = [
      player('Bal', { class: 11, specialization: 'Balance' }),
      player('Mist', { class: 10, specialization: 'Mistweaver' }),
      player('Blood', { class: 6, specialization: 'Blood' }),
      player('Surv', { class: 3, specialization: 'Survival ' }),
      player('None', { class: 8, specialization: ' ' })
    ];
    const byRole = (role: RoleFilter) => names(rosterRows(mixed, { ...allPlayers, role }, 'name', 'asc', order));

    expect(byRole('ranged')).toEqual(['Bal']);
    expect(byRole('melee')).toEqual(['Surv']);
    expect(byRole('dps')).toEqual(['Bal', 'Surv']);
    expect(byRole('healer')).toEqual(['Mist']);
    expect(byRole('tank')).toEqual(['Blood']);
  });
});

describe('guild timestamps', () => {
  it('reads the exporter\'s local time and zone', () => {
    expect(parseGuildTimestamp('2026-10-22 14:00:00 CEST')?.toISOString()).toBe('2026-10-22T12:00:00.000Z');
    expect(parseGuildTimestamp('2026-01-05 09:30:00 CET')?.toISOString()).toBe('2026-01-05T08:30:00.000Z');
    expect(parseGuildTimestamp('yesterday')).toBeUndefined();
    expect(timeZoneLabelOf('2026-10-22 14:00:00 CEST')).toBe('CEST');
    expect(timeZoneLabelOf('')).toBe('Local time');
    expect(timeZoneOffset('CEST')).toBe('+0200');
    expect(timeZoneOffset('Local time')).toBeUndefined();
  });
});

describe('legendaryTooltipHtml', () => {
  it('drops the item level note, durability, level requirement and sell price', () => {
    const html = '<td>Ring&nbsp;<small>ilvl</small><br />Durability 1 / 1<br />Requires Level 110<br />Effect<br>Sell Price: 1g</td>';

    expect(legendaryTooltipHtml(html)).toBe('<td>Ring<br />Effect</td>');
  });
});
