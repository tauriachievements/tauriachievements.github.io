import { describe, expect, it } from 'vitest';
import { GiveawayCharacter, rankGiveaway, sortGiveaway } from './christmas-giveaway';

const larahh: GiveawayCharacter = {
  name: 'Larahh', realm: 'Tauri', classId: 11, guild: 'Outlaws',
  achievementPoints: 21035, honorableKills: 337930, mythicPlusScore: 1700.5, raidScore: 4301, raidRole: 'healer', rating2v2: 1999
};
const zerololq: GiveawayCharacter = {
  name: 'Zerololq', realm: 'Evermoon', classId: 6, guild: 'Endless',
  achievementPoints: 20000, honorableKills: 47150, mythicPlusScore: 1045.4, raidScore: 6064, raidRole: 'tank', rating2v2: 2840
};
const nap: GiveawayCharacter = {
  name: 'Nap', realm: 'Evermoon', classId: 11, guild: 'Idiocracy',
  achievementPoints: 2450, honorableKills: 125, mythicPlusScore: 1470
};
const ghost: GiveawayCharacter = { name: 'Ghost', realm: 'Evermoon', notFound: true };

function names(characters: readonly GiveawayCharacter[]): string[] {
  return characters.map(character => character.name);
}

describe('sortGiveaway', () => {
  it('puts the highest value of the column first', () => {
    expect(names(sortGiveaway([zerololq, nap, larahh], 'achievementPoints', 'desc'))).toEqual(['Larahh', 'Zerololq', 'Nap']);
    expect(names(sortGiveaway([larahh, nap, zerololq], 'rating2v2', 'desc'))).toEqual(['Zerololq', 'Larahh', 'Nap']);
    expect(names(sortGiveaway([larahh, nap, zerololq], 'mythicPlusScore', 'desc'))).toEqual(['Larahh', 'Nap', 'Zerololq']);
  });

  it('counts a missing score or rating as 0', () => {
    expect(names(sortGiveaway([zerololq, larahh, nap], 'raidScore', 'asc'))).toEqual(['Nap', 'Larahh', 'Zerololq']);
    expect(names(sortGiveaway([nap, larahh, zerololq], 'raidScore', 'desc'))).toEqual(['Zerololq', 'Larahh', 'Nap']);
  });

  it('breaks a tie by name, in either direction', () => {
    const twin = { ...nap, name: 'Bap' };
    expect(names(sortGiveaway([nap, twin], 'honorableKills', 'desc'))).toEqual(['Bap', 'Nap']);
    expect(names(sortGiveaway([nap, twin], 'honorableKills', 'asc'))).toEqual(['Bap', 'Nap']);
  });

  it('keeps a character the armory does not know at the end', () => {
    expect(names(sortGiveaway([ghost, nap, larahh], 'achievementPoints', 'desc'))).toEqual(['Larahh', 'Nap', 'Ghost']);
    expect(names(sortGiveaway([ghost, nap, larahh], 'achievementPoints', 'asc'))).toEqual(['Nap', 'Larahh', 'Ghost']);
  });

  it('leaves the list it was given alone', () => {
    const list = [nap, larahh];
    sortGiveaway(list, 'achievementPoints', 'desc');
    expect(names(list)).toEqual(['Nap', 'Larahh']);
  });
});

describe('rankGiveaway', () => {
  const progtrix: GiveawayCharacter = {
    name: 'Progtrix', realm: 'Evermoon',
    achievementPoints: 5880, honorableKills: 9888, mythicPlusScore: 1901.2, raidScore: 5744, rating2v2: 2474
  };
  const gankuh: GiveawayCharacter = {
    name: 'Gankuh', realm: 'Evermoon',
    achievementPoints: 3345, honorableKills: 3238, mythicPlusScore: 1736.8, raidScore: 6193, rating2v2: 1476
  };
  const xyhop: GiveawayCharacter = {
    name: 'Xyhop', realm: 'Evermoon',
    achievementPoints: 20680, honorableKills: 77754, mythicPlusScore: 1228.3, raidScore: 4290, rating2v2: 1060
  };

  it('gives 5 points to the best of each stat down to 1 for the worst, most points first', () => {
    const results = rankGiveaway([xyhop, larahh, gankuh, zerololq, progtrix]);

    expect(results.map(({ character, points, total }) => [character.name, ...Object.values(points), total])).toEqual([
      ['Larahh', 5, 5, 3, 2, 3, 18],
      ['Zerololq', 3, 3, 1, 4, 5, 16],
      ['Progtrix', 2, 2, 5, 3, 4, 16],
      ['Gankuh', 1, 1, 4, 5, 2, 13],
      ['Xyhop', 4, 4, 2, 1, 1, 12]
    ]);
    expect(results.map(result => result.place)).toEqual([1, 2, 2, 4, 5]);
  });

  it('gives as many points for the best as there are characters', () => {
    const results = rankGiveaway([xyhop, larahh, gankuh]);

    expect(results.map(({ character, points }) => [character.name, points.achievementPoints])).toEqual([
      ['Larahh', 3], ['Gankuh', 1], ['Xyhop', 2]
    ]);
  });

  it('gives characters tied on a stat the same points, a missing value counting as 0', () => {
    const results = rankGiveaway([larahh, nap, { ...nap, name: 'Bap', rating2v2: 0 }, zerololq]);

    expect(Object.fromEntries(results.map(({ character, points }) => [character.name, points.rating2v2])))
      .toEqual({ Zerololq: 4, Larahh: 3, Nap: 2, Bap: 2 });
  });

  it('shares first place when the totals tie', () => {
    const results = rankGiveaway([nap, { ...nap, name: 'Bap' }]);

    expect(results.map(({ character, place }) => [character.name, place])).toEqual([['Bap', 1], ['Nap', 1]]);
  });
});
