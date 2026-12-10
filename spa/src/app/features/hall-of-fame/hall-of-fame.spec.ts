import { describe, expect, it } from 'vitest';
import { getArmoryUrl } from '../../game/armory';
import {
  ArenaHolderEntry,
  ChampionEntry,
  HallOfFameFile,
  HallOfFameSeason,
  arenaTitleCards,
  championGroups,
  pickSeason,
  seasonOptions,
  seasonParam
} from './hall-of-fame';

const champion = (name: string, classId: number, score: number, realm = 'Evermoon'): ChampionEntry =>
  ({ name, realm, guild: 'Skill Issue', classId, score });

const holder = (name: string, rating: number, spec = 71): ArenaHolderEntry =>
  ({ name, realm: 'Evermoon', guild: '', classId: 1, spec, rating, wins: 60, games: 80 });

const live: HallOfFameSeason = {
  id: 'legion-s2',
  name: 'Season 2 - Patch 7.1.0',
  startDate: '2027-01-18',
  generatedAt: '2027-02-01T10:00:00Z',
  mythicPlus: [
    { spec: 105, champions: [champion('Bark', 11, 1700), champion('Leaf', 11, 1700)] },
    { spec: 581, champions: [champion('Pashao', 12, 1800.4)] }
  ],
  raid: {
    name: 'The Emerald Nightmare',
    difficulty: 'Mythic',
    specOrder: [269, 259, 581, 250],
    champions: [{ spec: 581, champions: [champion('Bea', 12, 6969, 'Tauri')] }]
  },
  arena: [
    { bracket: '2v2', title: 'Gladiator', holders: [holder('Zerololq', 2838), holder('Wxz', 2823, 0)] },
    { bracket: '3v3', title: 'Season Gladiator', holders: [] }
  ]
};

const sealed: HallOfFameSeason = {
  ...live,
  id: 'legion-s1',
  name: 'Season 1 - Patch 7.0.3',
  startDate: '2026-09-16',
  sealedAt: '2027-01-17T20:00:00Z'
};

const file: HallOfFameFile = { version: 1, seasons: [live, sealed] };

describe('pickSeason', () => {
  it('opens the newest season by default and an older one by its id', () => {
    expect(pickSeason(file, null)).toBe(live);
    expect(pickSeason(file, 'legion-s1')).toBe(sealed);
    expect(pickSeason(file, 'legion-s9')).toBe(live);
    expect(pickSeason({ version: 1, seasons: [] }, null)).toBeUndefined();
  });
});

describe('seasonParam', () => {
  it('leaves the newest season out of the URL', () => {
    expect(seasonParam(file, live)).toBeNull();
    expect(seasonParam(file, sealed)).toBe('legion-s1');
  });
});

describe('seasonOptions', () => {
  it('lists every season by name, newest first', () => {
    expect(seasonOptions(file)).toEqual([
      { label: 'Season 2 - Patch 7.1.0', value: 'legion-s2' },
      { label: 'Season 1 - Patch 7.0.3', value: 'legion-s1' }
    ]);
  });
});

describe('championGroups', () => {
  const plaque = (season: HallOfFameSeason, specId: number) =>
    championGroups(season).flatMap(group => group.plaques).find(entry => entry.spec.id === specId)!;

  it("lists every spec under its role, damage, healers, then tanks, in the order of the season's Mythic tier list", () => {
    const groups = championGroups(live);

    expect(groups.map(group => [group.role, group.label, group.plaques.length])).toEqual([
      ['dps', 'Damage', 24],
      ['healer', 'Healers', 6],
      ['tank', 'Tanks', 6]
    ]);
    expect(groups[0].plaques.slice(0, 3).map(entry => entry.spec.id)).toEqual([269, 259, 71]);
    expect(groups[2].plaques.map(entry => entry.spec.id)).toEqual([581, 250, 73, 66, 268, 104]);
  });

  it("keeps the game's spec order in a season without a Mythic tier list", () => {
    const noRaid: HallOfFameSeason = { ...live, raid: undefined };

    expect(championGroups(noRaid)[2].plaques.map(entry => entry.spec.id)).toEqual([73, 66, 250, 268, 104, 581]);
  });

  it("puts a spec's Mythic+ and raid champions on its plaque, with the spec's art and class", () => {
    const vengeance = plaque(live, 581);

    expect([vengeance.className, vengeance.art]).toEqual(['Demon Hunter', 'assets/spec-art/demon-hunter-vengeance.webp']);
    expect(vengeance.mythicPlus.map(entry => [entry.name, entry.score])).toEqual([['Pashao', 1800.4]]);
    expect(vengeance.raid.map(entry => [entry.name, entry.score])).toEqual([['Bea', 6969]]);
    expect(plaque(live, 105).mythicPlus.map(entry => entry.name)).toEqual(['Bark', 'Leaf']);
    expect(plaque(live, 105).raid).toEqual([]);
    expect(plaque(live, 71).mythicPlus).toEqual([]);
  });

  it("links a live season's champions to their pages on this site, and a sealed season's to the armory", () => {
    expect(plaque(live, 581).mythicPlus[0].link).toEqual({ route: ['/mythic-plus', 'character', 'evermoon', 'Pashao'] });
    expect(plaque(live, 581).raid[0].link).toEqual({ route: ['/raid-logs', 'character', 'tauri', 'Bea'] });
    expect(plaque(sealed, 581).mythicPlus[0].link).toEqual({ href: getArmoryUrl('Pashao', 'Evermoon') });
    expect(plaque(sealed, 581).raid[0].link).toEqual({ href: getArmoryUrl('Bea', 'Tauri') });
  });

  it('leaves every raid plaque empty in a season without raid champions', () => {
    const noRaid: HallOfFameSeason = { ...live, raid: undefined };

    expect(championGroups(noRaid).flatMap(group => group.plaques).every(entry => entry.raid.length === 0)).toBe(true);
  });
});

describe('arenaTitleCards', () => {
  it("gives each bracket's title its holders, with their spec and armory link", () => {
    const [twos, threes] = arenaTitleCards(live);

    expect([twos.bracket, twos.title, twos.slug]).toEqual(['2v2', 'Gladiator', 'gladiator']);
    expect(twos.holders.map(entry => [entry.name, entry.rating, entry.specInfo?.spec])).toEqual([
      ['Zerololq', 2838, 'Arms'],
      ['Wxz', 2823, undefined]
    ]);
    expect(twos.holders[0].href).toBe(getArmoryUrl('Zerololq', 'Evermoon'));
    expect([threes.title, threes.slug, threes.holders]).toEqual(['Season Gladiator', 'season-gladiator', []]);
  });
});
