import { describe, expect, it } from 'vitest';
import { RaidBoss, RaidDifficulty, RaidItem, RaidKillDetails, RaidLootFile, RaidMember } from './raid-logs.types';
import { buildLootSnapshot, decodeLootSnapshot } from './raid-loot';

const BOOTS = 139200;
const RING = 139236;
const RELIC = 139249;
const RECIPE = 127934;

const boss = (index: number, slug: string): RaidBoss => ({ id: index, slug, name: slug, shortName: slug, index, portrait: '' });
const nythendra = boss(0, 'nythendra');
const ursoc = boss(1, 'ursoc');
const heroic: RaidDifficulty = { id: 15, slug: 'heroic', name: 'Heroic', shortName: 'HC', kills: 1 };
const mythic: RaidDifficulty = { id: 16, slug: 'mythic', name: 'Mythic', shortName: 'M', kills: 1 };

function kill(logId: number, killedAt: number, items: number[], options: Partial<RaidKillDetails> & { raiders?: number } = {}): RaidKillDetails {
  const { raiders = 20, ...rest } = options;
  return {
    realm: 'Tauri',
    logId,
    boss: nythendra,
    difficulty: heroic,
    killedAt,
    fightMs: 300_000,
    faction: 0,
    wipes: 0,
    deaths: 0,
    resurrects: 0,
    items,
    members: Array.from({ length: raiders }, () => ({}) as RaidMember),
    ...rest
  };
}

describe('buildLootSnapshot', () => {
  it('counts every copy of an item, the kills it dropped in, its most copies at once and its latest kill', () => {
    const file = buildLootSnapshot([
      kill(3, 3_000, [RING]),
      kill(1, 1_000, [RING, RING, BOOTS], { raiders: 15 }),
      kill(2, 2_000, [BOOTS])
    ], '2026-12-29T11:00:00Z');

    expect(file).toEqual({
      version: 1,
      generatedAt: '2026-12-29T11:00:00Z',
      bosses: ['nythendra'],
      difficulties: ['heroic'],
      encounters: [[0, 0, 3, 55, 3, 'Tauri', 1]],
      drops: [
        [0, BOOTS, 2, 2, 1, 'Tauri', 1, 'Tauri', 2, 2],
        [0, RING, 3, 2, 2, 'Tauri', 1, 'Tauri', 3, 3]
      ]
    });
  });

  it('leaves invalid logs out', () => {
    const file = buildLootSnapshot([kill(1, 1_000, [RING]), kill(2, 2_000, [RING, RING], { invalid: 'Bug abusing' })]);

    expect(file.encounters).toEqual([[0, 0, 1, 20, 1, 'Tauri', 1]]);
    expect(file.drops).toEqual([[0, RING, 1, 1, 1, 'Tauri', 1, 'Tauri', 1, 1]]);
  });

  it('counts a kill without loot, and only gear towards the biggest haul', () => {
    const file = buildLootSnapshot([kill(1, 1_000, []), kill(2, 2_000, [RECIPE, RECIPE, RECIPE]), kill(3, 3_000, [RELIC, BOOTS])]);

    expect(file.encounters).toEqual([[0, 0, 3, 60, 2, 'Tauri', 3]]);
  });

  it('keeps bosses and difficulties apart, in raid order', () => {
    const file = buildLootSnapshot([
      kill(4, 4_000, [RING], { boss: ursoc, difficulty: mythic }),
      kill(3, 3_000, [RING], { difficulty: mythic }),
      kill(2, 2_000, [RING], { boss: ursoc }),
      kill(1, 1_000, [RING])
    ]);

    expect(file.bosses).toEqual(['nythendra', 'ursoc']);
    expect(file.difficulties).toEqual(['heroic', 'mythic']);
    expect(file.encounters.map(([bossAt, difficultyAt]) => [bossAt, difficultyAt])).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]]);
    expect(file.drops.map(([encounter]) => encounter)).toEqual([0, 1, 2, 3]);
  });

  it('gives the same file whatever order the kills come in', () => {
    const kills = [kill(1, 1_000, [RING]), kill(2, 1_000, [RING]), kill(3, 1_000, [RING], { realm: 'WoD' })];

    expect(buildLootSnapshot([...kills].reverse())).toEqual(buildLootSnapshot(kills));
  });
});

describe('decodeLootSnapshot', () => {
  const items = new Map<number, RaidItem>([[RING, { id: RING, name: 'Grubby Silver Ring', quality: 4, icon: 'ring' }]]);
  const index = { bosses: [nythendra, ursoc], difficulties: [heroic, mythic], items };

  it('reads back what the build counted', () => {
    const data = decodeLootSnapshot(buildLootSnapshot([kill(1, 1_000, [RING, RING]), kill(2, 2_000, [])]), index);

    expect(data.encounters).toEqual([
      { boss: nythendra, difficulty: heroic, kills: 2, raiders: 40, haul: { count: 2, realm: 'Tauri', logId: 1 } }
    ]);
    expect(data.drops).toEqual([{
      encounter: data.encounters[0],
      item: items.get(RING),
      type: { kind: 'ring', label: 'Ring' },
      dropped: 2,
      killsWith: 1,
      most: { count: 2, realm: 'Tauri', logId: 1 },
      last: { realm: 'Tauri', logId: 1, killedAt: 1_000 }
    }]);
  });

  it('names an item the index doesn\'t know by its id, and gives a boss without gear no haul', () => {
    const data = decodeLootSnapshot(buildLootSnapshot([kill(1, 1_000, [RECIPE])]), index);

    expect(data.encounters[0].haul).toBeUndefined();
    expect(data.drops[0].item).toEqual({ id: RECIPE, name: `Item ${RECIPE}`, quality: 1, icon: '' });
    expect(data.drops[0].type).toBeUndefined();
  });

  it('skips a boss or difficulty the index doesn\'t have', () => {
    const file: RaidLootFile = buildLootSnapshot([kill(1, 1_000, [RING], { boss: ursoc })]);

    expect(decodeLootSnapshot(file, { ...index, bosses: [nythendra] })).toEqual({ encounters: [], drops: [] });
  });
});
