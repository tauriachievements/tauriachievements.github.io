import { describe, expect, it } from 'vitest';
import {
  averageItemLevel,
  averageTraits,
  traitProgress,
  decodeBossFile,
  decodeGenders,
  decodeIndex,
  decodeItemTooltips,
  decodeTalentTooltips,
  decodeTalents,
  formerCharactersOf,
  memberTalents,
  bossShortName,
  bossesInKillOrder,
  defaultDifficulty,
  raidWeekEnd,
  raidWeekStart
} from './raid-logs';
import { indexFile, index, nythendra, mythic, bossFile, kills } from './raid-logs.fixture';
import { RaidClearEntry } from './raid-logs.types';

describe('bossShortName', () => {
  it('cuts the name at its first comma, except for the bosses with a shorter name of their own', () => {
    expect(bossShortName({ slug: 'ilgynoth', name: "Il'gynoth, The Heart of Corruption" })).toBe("Il'gynoth");
    expect(bossShortName({ slug: 'ursoc', name: 'Ursoc' })).toBe('Ursoc');
    expect(bossShortName({ slug: 'elerethe-renferal', name: 'Elerethe Renferal' })).toBe('Elerethe');
    expect(bossShortName({ slug: 'dragons-of-nightmare', name: 'Dragons of Nightmare' })).toBe('Dragons');
  });
});

describe('decodeIndex', () => {
  it('reads kills, guilds, the top performers and the loot', () => {
    expect(index.generatedAt?.toISOString()).toBe('2026-10-12T16:00:00.000Z');
    expect(index.bosses.map(boss => boss.shortName)).toEqual(['Nythendra', "Il'gynoth"]);
    expect(index.kills).toHaveLength(5);
    expect(index.kills[0]).toMatchObject({ realm: 'Tauri', logId: 10, killedAt: 1_000_000, fightMs: 300_000, wipes: 2, deaths: 3 });
    expect(index.kills[0].guild?.name).toBe('Miracle');
    expect(index.kills[4].guild).toBeUndefined();
    expect(index.top.get('nythendra|mythic')?.dps).toMatchObject({ name: 'Sósa', perSecond: 700_303, logId: 10 });
    expect(index.top.get('nythendra|mythic')?.dps?.spec?.name).toBe('Frost');
    expect(index.items.get(139236)?.name).toBe('Grubby Silver Ring');
  });

  it('reads the kills added since the previous export, by logKey', () => {
    expect(index.previousGeneratedAt?.toISOString()).toBe('2026-10-11T16:00:00.000Z');
    expect([...index.newLogs]).toEqual(['wod/10']);

    const first = decodeIndex({ ...indexFile, previousGeneratedAt: undefined, newLogs: undefined });
    expect(first.previousGeneratedAt).toBeUndefined();
    expect(first.newLogs.size).toBe(0);
  });

  it('keeps invalid logs out of the kills and lists them apart, with their reason', () => {
    const flagged = decodeIndex({ ...indexFile, invalidLogs: [['Tauri', 11, 'Invalid log, bug abusing']] });

    expect(flagged.kills.map(kill => kill.logId)).toEqual([10, 12, 13, 10]);
    expect(flagged.invalidKills).toHaveLength(1);
    expect(flagged.invalidKills[0]).toMatchObject({ realm: 'Tauri', logId: 11, invalid: 'Invalid log, bug abusing' });
    expect(flagged.invalidLogs.get('tauri/11')).toBe('Invalid log, bug abusing');
    expect(index.invalidKills).toEqual([]);
    expect(index.kills.every(kill => kill.invalid === undefined)).toBe(true);
  });

  it('joins each full clear to its kills, and leaves out a clear with an invalid or unknown kill', () => {
    const clears: RaidClearEntry[] = [
      ['Tauri', 15, 'Tauri', [12, 1]],
      ['Tauri', 16, 'Evermoon', [10, 1]],
      ['Tauri', 16, 'Evermoon', [10, 89]]
    ];

    const decoded = decodeIndex({ ...indexFile, clears });
    expect(decoded.clears.map(clear => [clear.realm, clear.difficulty.slug, clear.kills.map(kill => kill.logId)]))
      .toEqual([['Tauri', 'heroic', [12, 13]], ['Evermoon', 'mythic', [10, 11]]]);
    expect(decoded.clears[1].kills[0]).toBe(decoded.kills[0]);

    const flagged = decodeIndex({ ...indexFile, clears, invalidLogs: [['Tauri', 11, 'Invalid log, bug abusing']] });
    expect(flagged.clears.map(clear => clear.kills.map(kill => kill.logId))).toEqual([[12, 13]]);
    expect(index.clears).toEqual([]);
  });

  it('gives specs the Legion spec icons', () => {
    expect(index.specs.get(64)?.icon).toContain('legion-static.tauri.hu');
  });

  it('finds the earlier classes of a name, by realm slug and name in any case', () => {
    const withFormer = decodeIndex({ ...indexFile, formerCharacters: [['Chalz', 'Evermoon', 5, [8, 9]]] });
    expect(formerCharactersOf(withFormer, 'evermoon', 'Chalz')).toEqual({ classId: 5, formerClassIds: [8, 9] });
    expect(formerCharactersOf(withFormer, 'evermoon', 'chalz')?.classId).toBe(5);
    expect(formerCharactersOf(withFormer, 'tauri', 'Chalz')).toBeUndefined();
    expect(index.formerCharacters.size).toBe(0);
  });
});

describe('decodeBossFile', () => {
  it('works out damage and healing (with absorbs) per second', () => {
    const [first] = kills;
    expect(first.members).toHaveLength(3);
    expect(first.members[0].dps).toBe(500_000);
    expect(first.members[2].hps).toBe(400_000);
    expect(first.items).toEqual([139236]);
    expect(first.guild?.name).toBe('Miracle');
  });

  it('shares one character object between the kills', () => {
    expect(kills[0].members[0].character).toBe(kills[1].members[0].character);
  });

  it('marks the row of a former character with the name', () => {
    const [kill] = decodeBossFile({
      ...bossFile,
      players: [...bossFile.players.slice(0, 2), ['Light', 'Evermoon', 2, 10, 1, 'Miracle', 1]]
    }, nythendra, mythic, index.specs, index.invalidLogs);
    expect(kill.members.map(member => member.character.former)).toEqual([false, false, true]);
  });

  it('marks an invalid log with its reason and leaves the others unmarked', () => {
    const marked = decodeBossFile(bossFile, nythendra, mythic, index.specs, new Map([['tauri/11', 'Invalid log, bug abusing']]));

    expect(marked.map(kill => kill.invalid)).toEqual([undefined, 'Invalid log, bug abusing']);
    expect('invalid' in marked[0]).toBe(false);
  });

  it('reads no talents or trinkets from a version 1 file', () => {

    expect(kills[0].members[0]).toMatchObject({ talents: '', trinkets: [] });
  });

  it('reads talents and the trinkets worn, from the trinket table', () => {
    const [kill] = decodeBossFile({
      ...bossFile,
      version: 2,
      trinkets: [
        [127842, 835, 'Infernal Alchemist Stone', 4, 'inv_alchemy_70_trinket'],
        [133644, 820, 'Memento of Angerboda', 3, 'inv_jewelry_trinket_05']
      ],
      logs: [['Tauri', 10, 1_000, 300_000, 0, 1, 2, 3, 1, [
        [0, 64, 870, 150_000_000, 0, 0, 0, 1, 0, 0, '1022.20', [0, 1]],
        [1, 63, 871, 120_000_000, 0, 0, 0, 1, 0, 0, '', [1]]
      ], []]]
    }, nythendra, mythic, index.specs, index.invalidLogs);

    const [frost, fire] = kill.members;
    expect(frost.traits).toBeUndefined();
    expect(frost.talents).toBe('1022.20');
    expect(frost.trinkets.map(trinket => `${trinket.name} ${trinket.itemLevel}`)).toEqual(['Infernal Alchemist Stone 835', 'Memento of Angerboda 820']);
    expect(fire.trinkets[0]).toBe(frost.trinkets[1]);
  });

  it('reads the artifact traits stored with a member, and none where the kill has none', () => {
    const [kill] = decodeBossFile({
      ...bossFile,
      version: 4,
      logs: [['Tauri', 10, 1_000, 300_000, 0, 1, 2, 3, 1, [
        [0, 64, 870, 150_000_000, 0, 0, 0, 1, 0, 0, '', [], 52],
        [1, 63, 871, 120_000_000, 0, 0, 0, 1, 0, 0, '', []]
      ], []]]
    }, nythendra, mythic, index.specs, index.invalidLogs);

    expect(kill.members.map(member => member.traits)).toEqual([52, undefined]);
  });
});

describe('memberTalents', () => {
  const table = decodeTalents({
    version: 2,
    specs: [[64, [
      [[205022, 'Ray of Frost', 'ray'], [205024, 'Lonely Winter', 'winter'], [205020, 'Bone Chilling', 'bone']],
      [[212653, 'Shimmer', 'shimmer'], [108839, 'Ice Floes', 'floes'], null]
    ]]]
  });
  const frost = index.specs.get(64);

  it('names the talent picked on each tier, nothing for an empty tier or a missing choice', () => {
    expect(memberTalents({ spec: frost, talents: '1.' }, table).map(talent => talent?.name)).toEqual(['Lonely Winter', undefined]);
    expect(memberTalents({ spec: frost, talents: '22' }, table).map(talent => talent?.name)).toEqual(['Bone Chilling', undefined]);
    expect(memberTalents({ spec: frost, talents: '01' }, table)[1]).toEqual({ id: 108839, name: 'Ice Floes', icon: 'floes' });
  });

  it('has nothing without talents or a table for the spec', () => {
    expect(memberTalents({ spec: frost, talents: '' }, table)).toEqual([]);
    expect(memberTalents({ spec: index.specs.get(63), talents: '01' }, table)).toEqual([]);
    expect(memberTalents({ spec: undefined, talents: '01' }, table)).toEqual([]);
  });
});

describe('decodeTalentTooltips', () => {
  it('joins the details into one line and keeps the description by spell', () => {
    const tooltips = decodeTalentTooltips({
      version: 1,
      spells: [
        [123986, ['40 yd range', '1 sec cast', '30 sec cooldown'], 'Hurls a torrent of Chi energy.'],
        [202297, [], '']
      ]
    });

    expect(tooltips.get(123986)).toEqual({ details: '40 yd range · 1 sec cast · 30 sec cooldown', description: 'Hurls a torrent of Chi energy.' });
    expect(tooltips.get(202297)).toEqual({ details: '', description: '' });
    expect(tooltips.get(1)).toBeUndefined();
  });
});

describe('decodeItemTooltips', () => {
  it("gives gear its type, with the secondary stats apart, and anything else only what it needs", () => {
    const tooltips = decodeItemTooltips({
      version: 1,
      items: [
        [139321, ['+1295 Haste'], 'Equip: A swarm of carrion insects.'],
        [138221, ['130 Armor', '+766 Agility or Strength or Intellect', '+1149 Stamina', '+597 Mastery', '+422 Critical Strike'], ''],
        [139249, [], ''],
        [139635, ['Requires Inscription (800)'], 'Use: Teaches you how to craft a Vantus Rune: Ursoc.']
      ]
    });

    expect(tooltips.get(139321)).toEqual({ details: 'Trinket', stats: '', secondaryStats: '+1295 Haste', description: 'Equip: A swarm of carrion insects.' });
    expect(tooltips.get(138221)).toEqual({
      details: 'Cloak',
      stats: '130 Armor\n+766 Agility or Strength or Intellect\n+1149 Stamina',
      secondaryStats: '+597 Mastery\n+422 Critical Strike',
      description: ''
    });
    expect(tooltips.get(139249)).toEqual({ details: 'Relic', stats: '', secondaryStats: '', description: '' });
    expect(tooltips.get(139635)).toEqual({ details: 'Requires Inscription (800)', stats: '', secondaryStats: '', description: 'Use: Teaches you how to craft a Vantus Rune: Ursoc.' });
    expect(tooltips.get(1)).toBeUndefined();
  });
});

describe('decodeGenders', () => {
  it('keys the corrected genders like characterKey', () => {
    const genders = decodeGenders({ v: 1, female: { Evermoon: ['Sósa'], WoD: ['Ama'] }, male: { Tauri: ['Kael'] } });
    expect([...genders.entries()]).toEqual([['tauri/Kael', 0], ['evermoon/Sósa', 1], ['wod/Ama', 1]]);
  });
});

describe('bossesInKillOrder', () => {
  it('puts the bosses in the order raiders kill them', () => {
    const slugs = ['nythendra', 'ilgynoth', 'elerethe-renferal', 'ursoc', 'dragons-of-nightmare', 'cenarius', 'xavius', 'new-boss'];
    const bosses = slugs.map((slug, bossIndex) => ({ slug, index: bossIndex }));
    expect(bossesInKillOrder(bosses).map(boss => boss.slug)).toEqual(
      ['nythendra', 'ursoc', 'dragons-of-nightmare', 'elerethe-renferal', 'ilgynoth', 'cenarius', 'xavius', 'new-boss']);
  });
});

describe('defaultDifficulty', () => {
  it('opens on the hardest difficulty with a kill', () => {
    expect(defaultDifficulty(index.difficulties)?.slug).toBe('mythic');
    expect(defaultDifficulty(index.difficulties.map(difficulty => ({ ...difficulty, kills: difficulty.id === 15 ? 1 : 0 })))?.slug).toBe('heroic');
  });
});

describe('raidWeekStart', () => {
  const weekStart = (at: string) => new Date(raidWeekStart(Date.parse(at))).toISOString();

  it('starts the raid week at the Wednesday reset, 09:00 on the Budapest server clock', () => {
    expect(weekStart('2026-10-29T12:00:00.000Z')).toBe('2026-10-28T08:00:00.000Z');
    expect(weekStart('2026-11-04T07:59:59.999Z')).toBe('2026-10-28T08:00:00.000Z');
    expect(weekStart('2026-11-04T08:00:00.000Z')).toBe('2026-11-04T08:00:00.000Z');
  });

  it('keeps the reset at 09:00 server time across the clock changes', () => {
    expect(weekStart('2026-10-22T12:00:00.000Z')).toBe('2026-10-21T07:00:00.000Z');
    expect(weekStart('2026-10-26T12:00:00.000Z')).toBe('2026-10-21T07:00:00.000Z');
    expect(weekStart('2026-10-28T07:30:00.000Z')).toBe('2026-10-21T07:00:00.000Z');
    expect(weekStart('2026-03-31T12:00:00.000Z')).toBe('2026-03-25T08:00:00.000Z');
    expect(weekStart('2026-04-01T07:00:00.000Z')).toBe('2026-04-01T07:00:00.000Z');
  });
});

describe('raidWeekEnd', () => {
  const weekEnd = (at: string) => new Date(raidWeekEnd(Date.parse(at))).toISOString();

  it('ends the raid week at the next Wednesday reset', () => {
    expect(weekEnd('2026-10-29T12:00:00.000Z')).toBe('2026-11-04T08:00:00.000Z');
    expect(weekEnd('2026-11-04T07:59:59.999Z')).toBe('2026-11-04T08:00:00.000Z');
    expect(weekEnd('2026-11-04T08:00:00.000Z')).toBe('2026-11-11T08:00:00.000Z');
  });

  it('keeps the next reset at 09:00 server time across the clock changes', () => {
    expect(weekEnd('2026-10-22T12:00:00.000Z')).toBe('2026-10-28T08:00:00.000Z');
    expect(weekEnd('2026-03-26T12:00:00.000Z')).toBe('2026-04-01T07:00:00.000Z');
  });
});

describe('averageItemLevel', () => {
  it('averages the item level of everyone in the kill', () => {
    expect(averageItemLevel([{ itemLevel: 880 }, { itemLevel: 875 }, { itemLevel: 870 }, { itemLevel: 878 }])).toBe(875.75);
  });

  it('counts a low item level like any other', () => {
    expect(averageItemLevel([{ itemLevel: 880 }, { itemLevel: 300 }])).toBe(590);
  });

  it('has no average for a kill without members', () => {
    expect(averageItemLevel([])).toBeUndefined();
  });
});

describe('averageTraits', () => {
  it('averages the artifact traits of the members whose traits were read', () => {
    expect(averageTraits([{ traits: 52 }, { traits: undefined }, { traits: 41 }, { traits: 34 }])).toBeCloseTo(42.33, 2);
  });

  it('has no average for a kill where no member has traits', () => {
    expect(averageTraits([{ traits: undefined }, { traits: undefined }])).toBeUndefined();
    expect(averageTraits([])).toBeUndefined();
  });
});

describe('traitProgress', () => {
  it('runs from the first kill with traits to the last one', () => {
    expect(traitProgress([{ traits: undefined }, { traits: 34 }, { traits: 38 }, { traits: 41 }, { traits: undefined }]))
      .toEqual({ first: 34, last: 41 });
  });

  it('starts and ends on the same count when one kill has traits', () => {
    expect(traitProgress([{ traits: undefined }, { traits: 35 }])).toEqual({ first: 35, last: 35 });
  });

  it('has no progress when no kill has traits', () => {
    expect(traitProgress([{ traits: undefined }])).toBeUndefined();
    expect(traitProgress([])).toBeUndefined();
  });
});
