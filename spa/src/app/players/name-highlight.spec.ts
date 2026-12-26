import { describe, expect, it } from 'vitest';
import { CLASS_COLORS } from '../game/class-colors';
import { HighlightedPlayer, nameHighlightClasses, plainNameColor } from './name-highlight';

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

describe('plainNameColor', () => {
  it('gives a player without a rare achievement their class colour', () => {
    expect(plainNameColor({ ...player(), class: 11 })).toBe(CLASS_COLORS[11]);
    expect(plainNameColor({ ...player({ faction: 'Horde' }), class: 8 })).toBe(CLASS_COLORS[8]);
  });

  it('leaves a glowing name to its own tone', () => {
    const glowing: Partial<HighlightedPlayer>[] = [
      { gladiatorTitleCount: 1 },
      { gladiatorMountCount: 1 },
      { ratedBattlegroundHeroCount: 1 },
      { realmFirstCount: 1 },
      { isNewRareAchievementCharacter: true },
      { hasScarabLord: true }
    ];

    for (const overrides of glowing) {
      expect(plainNameColor({ ...player(overrides), class: 11 }), JSON.stringify(overrides)).toBeUndefined();
    }
  });

  it('has no colour for an unknown class', () => {
    expect(plainNameColor({ ...player(), class: 99 })).toBeUndefined();
  });
});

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
