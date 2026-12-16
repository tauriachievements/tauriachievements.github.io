import { describe, expect, it } from 'vitest';
import { GiveawayCharacter, sortGiveaway } from './christmas-giveaway';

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
