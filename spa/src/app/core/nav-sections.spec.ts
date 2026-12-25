import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS, findNavLocation } from './nav-sections';

function locate(url: string): string | undefined {
  const location = findNavLocation(url);
  return location && `${location.section.label} / ${location.page.label}`;
}

describe('findNavLocation', () => {
  it('matches the home page only on the exact root', () => {
    expect(locate('/')).toBe('Ladder / Players');
    expect(locate('/?realm=tauri&sort=hk')).toBe('Ladder / Players');
    expect(locate('/#top')).toBe('Ladder / Players');
  });

  it('ignores query strings, fragments, matrix params and a trailing slash', () => {
    expect(locate('/mythic-plus?dungeon=3&page=2')).toBe('Mythic+ / Leaderboard');
    expect(locate('/mythic-plus/stats#weeks')).toBe('Mythic+ / Statistics');
    expect(locate('/guilds;realm=wod')).toBe('Ladder / Guild rankings');
    expect(locate('/played-since-legion?class=3')).toBe('Ladder / Played since Legion');
    expect(locate('/stats/')).toBe('Realm stats / Realm stats');
    expect(locate('/arena?x=1')).toBe('PvP / Arena');
  });

  it('files deeper routes under the page they belong to', () => {
    expect(locate('/arthas-tauri/mythic-plus')).toBe('Mythic+ / Leaderboard');
    expect(locate('/mythic-plus/guild/evermoon/Skill%20Issue')).toBe('Mythic+ / Leaderboard');
    expect(locate('/raid-logs/boss/xavius-heroic')).toBe('Raids / Raid logs');
    expect(locate('/raid-logs/log/evermoon/12345')).toBe('Raids / Raid logs');
    expect(locate('/raid-logs/run/evermoon/12345')).toBe('Raids / Raid logs');
    expect(locate('/raid-logs/guild/tauri/Some%20Guild')).toBe('Raids / Guild progression');
    expect(locate('/name-tauri/raids?difficulty=mythic')).toBe('Raids / Character rankings');
    expect(locate('/diaara-evermoon/pvp?bracket=3v3')).toBe('PvP / Arena');
    expect(locate('/s%C3%B3sa-evermoon/pvp')).toBe('PvP / Arena');
  });

  it('keeps a sibling route out of a shorter page path', () => {
    expect(locate('/raid-logs/leaderboard')).toBe('Raids / Character rankings');
    expect(locate('/raid-logs/guilds?difficulty=heroic')).toBe('Raids / Guild progression');
    expect(locate('/raid-logs/clears?difficulty=heroic')).toBe('Raids / Fastest clears');
    expect(locate('/raid-logs/stats')).toBe('Raids / Raid statistics');
    expect(locate('/raid-logs/tier-list?difficulty=normal')).toBe('Raids / Tier list');
    expect(locate('/mythic-plus/records')).toBe('Mythic+ / Records');
    expect(locate('/mythic-plus/tier-list?level=15')).toBe('Mythic+ / Tier list');
    expect(locate('/legion-key-history-addon')).toBe('Mythic+ / Addon');
    expect(locate('/arena/stats?bracket=3v3')).toBe('PvP / Arena statistics');
    expect(locate('/raid-logs-old')).toBeUndefined();
  });

  it('leaves pages outside the navigation unmatched', () => {
    expect(locate('/endless-9f4c446e-5fef-4265-b4c6-2fc5d61e5e59')).toBeUndefined();
    expect(locate('/k7m2q9v4x8p3n6z')).toBeUndefined();
    expect(locate('/k7m2q9v4x8p3n6z/new-findings')).toBeUndefined();
    expect(locate('/xyhop-evermoon')).toBeUndefined();
    expect(locate('/xyhop-evermoon/elsewhere')).toBeUndefined();
  });

  it('names the group a grouped page sits in', () => {
    expect(findNavLocation('/raid-logs/talents?difficulty=mythic')?.group?.label).toBe('Analytics');
    expect(findNavLocation('/name-tauri/raids')?.group?.label).toBe('Logs & rankings');
    expect(findNavLocation('/emerald-nightmare')?.group?.label).toBe('Realm first race');
    expect(findNavLocation('/trial-of-valor')?.group?.label).toBe('Realm first race');
    expect(findNavLocation('/mythic-plus/stats')?.group).toBeUndefined();
  });

  it('lists every page path once', () => {
    const paths = NAV_SECTIONS.flatMap((section) => section.pages.map((page) => page.path));

    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toHaveLength(33);
  });

  it('files the Christmas giveaway under its own section, short as Giveaway in the bar', () => {
    expect(locate('/christmas-giveaway')).toBe('Giveaway / Christmas giveaway');
  });

  it('files the Season champions and the AP chest looters under Hall of Fame', () => {
    expect(locate('/hall-of-fame')).toBe('Hall of Fame / Season champions');
    expect(locate('/hall-of-fame?season=legion-s1')).toBe('Hall of Fame / Season champions');
    expect(locate('/ap-chest-looters')).toBe('Hall of Fame / AP chest looters');
  });
});

describe('NAV_SECTIONS order', () => {
  it('puts the Giveaway last, after Hall of Fame', () => {
    expect(NAV_SECTIONS.map((section) => section.label)).toEqual([
      'Ladder', 'Achievements', 'PvP', 'Raids', 'Mythic+', 'Realm stats', 'Hall of Fame', 'Giveaway'
    ]);
  });

  it('lists the Season champions first in Hall of Fame and leaves the Achievements without the AP chest looters', () => {
    const pages = (id: string) => NAV_SECTIONS.find((section) => section.id === id)!.pages.map((page) => page.label);

    expect(pages('hall-of-fame')).toEqual(['Season champions', 'AP chest looters']);
    expect(pages('achievements')).toEqual(['Rare achievements', 'New rare characters']);
  });
});

describe('NAV_SECTIONS groups', () => {
  const raids = NAV_SECTIONS.find((section) => section.id === 'raids')!;

  it('splits Raids into Logs & rankings, Analytics and Realm first race', () => {
    const groups = raids.groups?.map((group) => [group.label, group.pages.map((page) => page.label)]);

    expect(groups).toEqual([
      ['Logs & rankings', ['Raid logs', 'Guild progression', 'Fastest clears', 'Character rankings']],
      ['Analytics', ['Raid statistics', 'Tier list', 'Damage & healing', 'Talent analytics', 'Trinket analytics', 'Trait analytics']],
      ['Realm first race', ['Race to Trial of Valor', 'Race to Emerald Nightmare', 'Realm first history']]
    ]);
  });

  it('lists a grouped section\'s pages group by group', () => {
    expect(raids.pages).toEqual(raids.groups!.flatMap((group) => group.pages));
  });

  it('gives every group an id no other group has', () => {
    const ids = NAV_SECTIONS.flatMap((section) => section.groups?.map((group) => group.id) ?? []);

    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
  });

  it('leaves the other sections as plain lists', () => {
    const grouped = NAV_SECTIONS.filter((section) => section.groups).map((section) => section.id);

    expect(grouped).toEqual(['raids']);
  });
});
