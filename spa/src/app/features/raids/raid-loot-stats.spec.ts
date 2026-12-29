import { describe, expect, it } from 'vitest';
import { RaidBoss, RaidDifficulty, RaidItem, RaidKillDetails, RaidMember } from './raid-logs.types';
import { LootData, buildLootSnapshot, decodeLootSnapshot } from './raid-loot';
import {
  bossLoot,
  chanceGrid,
  filterLoot,
  formatChance,
  formatOdds,
  isGear,
  kindRows,
  lootHighlights,
  lootRows,
  lootTotals,
  rarest
} from './raid-loot-stats';

const BOOTS = 139200;
const RING = 139236;
const RELIC = 139249;
const CLOAK = 138221;
const SATYR_SHOULDERS = 141006;
const HISTORY = 138781;

const boss = (index: number, slug: string): RaidBoss => ({ id: index, slug, name: slug, shortName: slug, index, portrait: '' });
const nythendra = boss(0, 'nythendra');
const ilgynoth = boss(1, 'ilgynoth');
const ursoc = boss(2, 'ursoc');
const difficulty = (id: number, slug: string): RaidDifficulty => ({ id, slug, name: slug, shortName: slug, kills: 1 });
const normal = difficulty(14, 'normal');
const heroic = difficulty(15, 'heroic');

const NAMES: ReadonlyArray<[number, string, number]> = [
  [BOOTS, 'Boots', 4], [RING, 'Ring', 4], [RELIC, 'Relic', 4], [CLOAK, 'Cloak', 4], [SATYR_SHOULDERS, 'Shoulders', 4], [HISTORY, 'History', 3]
];
const index = {
  bosses: [nythendra, ilgynoth, ursoc],
  difficulties: [normal, heroic],
  items: new Map<number, RaidItem>(NAMES.map(([id, name, quality]) => [id, { id, name, quality, icon: '' }]))
};

let nextLog = 0;
function kill(items: number[], raidBoss = nythendra, on = heroic, raiders = 10): RaidKillDetails {
  nextLog++;
  return {
    realm: 'Tauri',
    logId: nextLog,
    boss: raidBoss,
    difficulty: on,
    killedAt: nextLog * 1_000,
    fightMs: 300_000,
    faction: 0,
    wipes: 0,
    deaths: 0,
    resurrects: 0,
    items,
    members: Array.from({ length: raiders }, () => ({}) as RaidMember)
  };
}

function loot(...kills: RaidKillDetails[]): LootData {
  return decodeLootSnapshot(buildLootSnapshot(kills), index);
}

const find = (data: LootData, id: number) => lootRows(data.drops).find(row => row.item.id === id);

describe('filterLoot', () => {
  const data = loot(kill([RING]), kill([RING], nythendra, normal), kill([CLOAK], ursoc));

  it('keeps one boss, one difficulty or both, encounters and drops alike', () => {
    expect(filterLoot(data, {})).toEqual(data);
    expect(filterLoot(data, { boss: nythendra }).encounters.map(entry => entry.difficulty)).toEqual([normal, heroic]);
    expect(filterLoot(data, { difficulty: heroic }).drops.map(drop => drop.item.id)).toEqual([RING, CLOAK]);
    const both = filterLoot(data, { boss: ursoc, difficulty: normal });
    expect(both).toEqual({ encounters: [], drops: [] });
  });
});

describe('lootTotals', () => {
  it('counts gear apart from recipes and the like, per kill and per raider', () => {
    const totals = lootTotals(loot(kill([RING, BOOTS, HISTORY], nythendra, heroic, 12), kill([RING], ursoc, heroic, 18)));

    expect(totals).toEqual({ kills: 2, gear: 3, other: 1, gearPerKill: 1.5, raidersPerGear: 10 });
  });

  it('has no raiders per item without gear', () => {
    expect(lootTotals(loot())).toEqual({ kills: 0, gear: 0, other: 0, gearPerKill: 0 });
    expect(lootTotals(loot(kill([HISTORY]))).raidersPerGear).toBeUndefined();
  });
});

describe('lootRows', () => {
  it('orders by copies dropped, then by chance, then by name', () => {
    const rows = lootRows(loot(kill([RING, RING, BOOTS]), kill([RELIC, BOOTS]), kill([RELIC])).drops);

    expect(rows.map(row => [row.item.name, row.dropped, row.killsWith])).toEqual([['Boots', 2, 2], ['Relic', 2, 2], ['Ring', 2, 1]]);
  });

  it('takes the chance as the share of kills with at least one copy', () => {
    const data = loot(kill([RING, RING]), kill([RING]), kill([]), kill([BOOTS]));

    expect(find(data, RING)).toMatchObject({ dropped: 3, killsWith: 2, kills: 4, chance: .5 });
  });

  it('adds the difficulties up, and leaves out one the item never dropped on', () => {
    const data = loot(
      kill([RING], nythendra, normal), kill([], nythendra, normal),
      kill([RING, SATYR_SHOULDERS], nythendra, heroic), kill([RING], nythendra, heroic)
    );

    expect(find(data, RING)).toMatchObject({ dropped: 3, kills: 4, chance: .75 });
    expect(find(data, SATYR_SHOULDERS)).toMatchObject({ dropped: 1, kills: 2, chance: .5 });
  });

  it('merges an item several bosses drop, with its most copies at once and its latest drop', () => {
    const data = loot(kill([HISTORY, HISTORY], ursoc), kill([HISTORY], nythendra));
    const row = find(data, HISTORY)!;

    expect(row.bosses).toEqual([nythendra, ursoc]);
    expect(row.most).toMatchObject({ count: 2, encounter: { boss: ursoc } });
    expect(row.last.logId).toBe(row.most.logId + 1);
  });
});

describe('isGear', () => {
  it('is an item with a type', () => {
    const rows = lootRows(loot(kill([RING, HISTORY])).drops);

    expect(rows.filter(isGear).map(row => row.item.name)).toEqual(['Ring']);
  });
});

describe('kindRows', () => {
  it('sums each type of gear, the most dropped first, sized against the largest', () => {
    const rows = kindRows(lootRows(loot(kill([RING, RING, BOOTS, SATYR_SHOULDERS, RING, RING, HISTORY]), kill([RELIC, RELIC])).drops));

    expect(rows).toEqual([
      { kind: 'ring', label: 'Rings', items: 1, dropped: 4, share: .5, size: 100 },
      { kind: 'leather', label: 'Leather', items: 2, dropped: 2, share: .25, size: 50 },
      { kind: 'relic', label: 'Relics', items: 1, dropped: 2, share: .25, size: 50 }
    ]);
  });
});

describe('rarest', () => {
  it('is the gear with the lowest chance, the fewer copies on a tie', () => {
    const rows = lootRows(loot(kill([RING, BOOTS, BOOTS, HISTORY]), kill([RING, RELIC])).drops);

    expect(rarest(rows)?.item.name).toBe('Relic');
    expect(rarest([])).toBeUndefined();
  });
});

describe('bossLoot', () => {
  it('sums each boss in the order raiders kill them, with its most and least common gear', () => {
    const bosses = bossLoot(loot(
      kill([CLOAK], ilgynoth),
      kill([RING, RING, BOOTS, HISTORY], nythendra), kill([RING], nythendra),
      kill([HISTORY], ursoc)
    ));

    expect(bosses.map(entry => entry.boss)).toEqual([nythendra, ursoc, ilgynoth]);
    expect(bosses[0]).toMatchObject({ kills: 2, gear: 4, gearPerKill: 2, common: { item: { name: 'Ring' } }, rare: { item: { name: 'Boots' } } });
    expect(bosses[1]).toMatchObject({ kills: 1, gear: 0, gearPerKill: 0 });
    expect(bosses[1].common).toBeUndefined();
  });
});

describe('lootHighlights', () => {
  it('picks the most dropped, the rarest, the most copies at once and the biggest haul', () => {
    const highlights = lootHighlights(loot(
      kill([RING, HISTORY, HISTORY, HISTORY]), kill([RING]), kill([RING]),
      kill([CLOAK, CLOAK, BOOTS], ursoc, normal), kill([CLOAK], ursoc, normal), kill([], ursoc, normal)
    ));

    expect(highlights.common?.item.name).toBe('Ring');
    expect(highlights.rare?.item.name).toBe('Boots');
    expect(highlights.most).toMatchObject({ item: { name: 'Cloak' }, most: { count: 2 } });
    expect(highlights.haul).toMatchObject({ count: 3, encounter: { boss: ursoc, difficulty: normal } });
  });

  it('is empty without gear', () => {
    expect(lootHighlights(loot(kill([HISTORY])))).toEqual({});
  });
});

describe('chanceGrid', () => {
  const data = loot(
    kill([RING], nythendra, normal), kill([], nythendra, normal),
    kill([RING, RING, BOOTS, HISTORY], nythendra, heroic)
  );

  it('sets each gear item\'s chance on every difficulty side by side, blank where it never dropped', () => {
    const grid = chanceGrid(data);

    expect(grid.difficulties).toEqual([{ difficulty: normal, kills: 2 }, { difficulty: heroic, kills: 1 }]);
    expect(grid.rows.map(({ row, cells }) => [row.item.name, cells])).toEqual([
      ['Ring', [{ chance: .5, dropped: 1 }, { chance: 1, dropped: 2 }]],
      ['Boots', [undefined, { chance: 1, dropped: 1 }]]
    ]);
  });
});

describe('formatChance', () => {
  it('keeps one decimal under 10%', () => {
    expect([1, .574, .0996, .052, .004, .0004].map(formatChance)).toEqual(['100%', '57%', '10%', '5.2%', '0.4%', '<0.1%']);
  });
});

describe('formatOdds', () => {
  it('reads as one kill in how many', () => {
    expect([1, .8, .5, .2381, .05, .0006].map(formatOdds)).toEqual(['Every kill', '1 in 1.3', '1 in 2', '1 in 4.2', '1 in 20', '1 in 1,667']);
  });
});
