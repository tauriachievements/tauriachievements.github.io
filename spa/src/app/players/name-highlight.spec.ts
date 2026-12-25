import { describe, expect, it } from 'vitest';
import { HighlightedPlayer, nameHighlightClasses } from './name-highlight';

function player(overrides: Partial<HighlightedPlayer> = {}): HighlightedPlayer {
  return {
    faction: 'Alliance',
    gladiatorTitleCount: 0,
    gladiatorMountCount: 0,
    ratedBattlegroundHeroCount: 0,
    realmFirstCount: 0,
    isNewRareAchievementCharacter: false,
    ...overrides
  };
}

describe('nameHighlightClasses', () => {
  it('leaves a player without a rare achievement plain', () => {
    expect(nameHighlightClasses(player())).toBe('');
  });

  it('gives each kind of rare achievement its own tone and line', () => {
    expect(nameHighlightClasses(player({ gladiatorTitleCount: 1 }))).toBe('name-text--title name-line--title');
    expect(nameHighlightClasses(player({ realmFirstCount: 1 }))).toBe('name-text--realm-first name-line--realm-first');
  });

  it('draws a Gladiator mount in the faction\'s tone', () => {
    expect(nameHighlightClasses(player({ gladiatorMountCount: 1 }))).toBe('name-text--alliance name-line--alliance');
    expect(nameHighlightClasses(player({ gladiatorMountCount: 1, faction: 'Horde' }))).toBe('name-text--horde name-line--horde');
  });

  it('puts a halo and no line on a Rated Battleground hero', () => {
    expect(nameHighlightClasses(player({ ratedBattlegroundHeroCount: 1 }))).toBe('name-text--alliance name-halo--alliance');
    expect(nameHighlightClasses(player({ ratedBattlegroundHeroCount: 1, faction: 'Horde' }))).toBe('name-text--horde name-halo--horde');
  });

  it('puts the Gladiator title before the mount', () => {
    expect(nameHighlightClasses(player({ gladiatorTitleCount: 1, gladiatorMountCount: 2, faction: 'Horde' })))
      .toBe('name-text--title name-line--title');
  });

  it('shows a realm first in the text and the Gladiator reward in the line', () => {
    expect(nameHighlightClasses(player({ realmFirstCount: 1, gladiatorTitleCount: 1 }))).toBe('name-text--realm-first name-line--title');
    expect(nameHighlightClasses(player({ realmFirstCount: 1, gladiatorMountCount: 1 }))).toBe('name-text--realm-first name-line--alliance');
  });

  it('keeps a Horde Gladiator mount red beside a realm first', () => {
    expect(nameHighlightClasses(player({ realmFirstCount: 1, gladiatorMountCount: 1, faction: 'Horde' })))
      .toBe('name-text--horde name-line--horde');
  });

  it('shows a hero with a realm first in the faction\'s tone over the realm first line', () => {
    expect(nameHighlightClasses(player({ realmFirstCount: 1, ratedBattlegroundHeroCount: 1, faction: 'Horde' })))
      .toBe('name-text--horde name-line--realm-first name-halo--horde');
  });

  it('puts a new rare character before everything else', () => {
    expect(nameHighlightClasses(player({ isNewRareAchievementCharacter: true, realmFirstCount: 1, gladiatorTitleCount: 1 })))
      .toBe('name-text--new-rare name-line--new-rare');
  });

  it('gives a Scarab Lord their own tone, whatever else they have', () => {
    expect(nameHighlightClasses(player({ hasScarabLord: true, realmFirstCount: 1, gladiatorTitleCount: 1, gladiatorMountCount: 1, faction: 'Horde' })))
      .toBe('name-text--scarab-lord name-line--scarab-lord');
  });
});
