import { RaidBoss, RaidDifficulty, RaidItem } from './raid-logs.types';
import { bossesInKillOrder } from './raid-logs';
import { LootData, LootDrop, LootEncounter, LootLog, LootPeak } from './raid-loot';
import { LOOT_KINDS, LootKind, LootType } from './raid-loot-items';

export interface LootFilter {
  boss?: RaidBoss;
  difficulty?: RaidDifficulty;
}

export interface LootTotals {
  kills: number;
  gear: number;
  other: number;
  gearPerKill: number;
  raidersPerGear?: number;
}

export interface LootMost extends LootPeak {
  encounter: LootEncounter;
}

export interface LootRow {
  item: RaidItem;
  type?: LootType;
  bosses: RaidBoss[];
  dropped: number;
  killsWith: number;
  kills: number;
  chance: number;
  most: LootMost;
  last: LootLog & { killedAt: number };
}

export interface KindRow {
  kind: LootKind;
  label: string;
  items: number;
  dropped: number;
  share: number;
  size: number;
}

export interface BossLoot {
  boss: RaidBoss;
  kills: number;
  gear: number;
  gearPerKill: number;
  common?: LootRow;
  rare?: LootRow;
}

export interface LootHighlights {
  common?: LootRow;
  rare?: LootRow;
  most?: LootRow;
  haul?: LootMost;
}

export interface ChanceCell {
  chance: number;
  dropped: number;
}

export interface ChanceGrid {
  difficulties: Array<{ difficulty: RaidDifficulty; kills: number }>;
  rows: Array<{ row: LootRow; cells: Array<ChanceCell | undefined> }>;
}

function sum<T>(items: readonly T[], value: (item: T) => number): number {
  return items.reduce((total, item) => total + value(item), 0);
}

export function filterLoot(data: LootData, { boss, difficulty }: LootFilter): LootData {
  const matches = (encounter: LootEncounter) =>
    (!boss || encounter.boss === boss) && (!difficulty || encounter.difficulty === difficulty);
  return {
    encounters: data.encounters.filter(matches),
    drops: data.drops.filter(drop => matches(drop.encounter))
  };
}

export function lootTotals({ encounters, drops }: LootData): LootTotals {
  const kills = sum(encounters, encounter => encounter.kills);
  const gear = sum(drops.filter(isGear), drop => drop.dropped);
  return {
    kills,
    gear,
    other: sum(drops, drop => drop.dropped) - gear,
    gearPerKill: kills ? gear / kills : 0,
    ...(gear ? { raidersPerGear: sum(encounters, encounter => encounter.raiders) / gear } : {})
  };
}

export function lootRows(drops: readonly LootDrop[]): LootRow[] {
  const byItem = new Map<number, LootDrop[]>();
  for (const drop of drops) {
    const known = byItem.get(drop.item.id);
    if (known) {
      known.push(drop);
    } else {
      byItem.set(drop.item.id, [drop]);
    }
  }

  return [...byItem.values()]
    .map((itemDrops): LootRow => {
      const [{ item, type }] = itemDrops;
      const kills = sum(itemDrops, drop => drop.encounter.kills);
      const killsWith = sum(itemDrops, drop => drop.killsWith);
      const peak = itemDrops.reduce((best, drop) => (drop.most.count > best.most.count ? drop : best));
      return {
        item,
        type,
        bosses: bossesInKillOrder([...new Set(itemDrops.map(drop => drop.encounter.boss))]),
        dropped: sum(itemDrops, drop => drop.dropped),
        killsWith,
        kills,
        chance: killsWith / kills,
        most: { ...peak.most, encounter: peak.encounter },
        last: itemDrops.reduce((latest, drop) => (drop.last.killedAt > latest.last.killedAt ? drop : latest)).last
      };
    })
    .sort((a, b) => b.dropped - a.dropped || b.chance - a.chance || a.item.name.localeCompare(b.item.name));
}

export function isGear(row: { type?: LootType }): boolean {
  return row.type !== undefined;
}

export function kindRows(rows: readonly LootRow[]): KindRow[] {
  const total = sum(rows.filter(isGear), row => row.dropped);
  const kinds = LOOT_KINDS.map(({ kind, label }) => {
    const matching = rows.filter(row => row.type?.kind === kind);
    return { kind, label, items: matching.length, dropped: sum(matching, row => row.dropped) };
  }).filter(entry => entry.dropped > 0);
  const largest = kinds.reduce((most, entry) => Math.max(most, entry.dropped), 0);

  return kinds
    .map(entry => ({ ...entry, share: entry.dropped / total, size: (entry.dropped / largest) * 100 }))
    .sort((a, b) => b.dropped - a.dropped);
}

function best(rows: readonly LootRow[], compare: (a: LootRow, b: LootRow) => number): LootRow | undefined {
  return rows.filter(isGear).sort(compare)[0];
}

export function rarest(rows: readonly LootRow[]): LootRow | undefined {
  return best(rows, (a, b) => a.chance - b.chance || a.dropped - b.dropped);
}

export function bossLoot(data: LootData): BossLoot[] {
  return bossesInKillOrder([...new Set(data.encounters.map(encounter => encounter.boss))]).map(boss => {
    const loot = filterLoot(data, { boss });
    const { kills, gear, gearPerKill } = lootTotals(loot);
    const rows = lootRows(loot.drops);
    return { boss, kills, gear, gearPerKill, common: rows.find(isGear), rare: rarest(rows) };
  });
}

export function lootHighlights(data: LootData): LootHighlights {
  const rows = lootRows(data.drops);
  const common = rows.find(isGear);
  const rare = rarest(rows);
  const most = best(rows, (a, b) => b.most.count - a.most.count);
  const haul = data.encounters.reduce<LootMost | undefined>(
    (biggest, encounter) =>
      encounter.haul && encounter.haul.count > (biggest?.count ?? 0) ? { ...encounter.haul, encounter } : biggest,
    undefined
  );
  return common && rare && most && haul ? { common, rare, most, haul } : {};
}

export function chanceGrid(data: LootData): ChanceGrid {
  const difficulties = [...new Set(data.encounters.map(encounter => encounter.difficulty))].sort((a, b) => a.id - b.id);
  const perDifficulty = difficulties.map(difficulty => {
    const loot = filterLoot(data, { difficulty });
    return new Map(lootRows(loot.drops).map(row => [row.item.id, row]));
  });

  return {
    difficulties: difficulties.map(difficulty => ({
      difficulty,
      kills: sum(data.encounters.filter(encounter => encounter.difficulty === difficulty), encounter => encounter.kills)
    })),
    rows: lootRows(data.drops)
      .filter(isGear)
      .map(row => ({
        row,
        cells: perDifficulty.map(rows => {
          const match = rows.get(row.item.id);
          return match && { chance: match.chance, dropped: match.dropped };
        })
      }))
  };
}

export function formatChance(chance: number): string {
  const percent = chance * 100;
  if (percent >= 9.95) {
    return `${Math.round(percent)}%`;
  }
  return percent < .1 ? '<0.1%' : `${Number(percent.toFixed(1))}%`;
}

export function formatOdds(chance: number): string {
  if (chance >= 1) {
    return 'Every kill';
  }
  const kills = 1 / chance;
  const rounded = kills < 10 ? Math.round(kills * 10) / 10 : Math.round(kills);
  return `1 in ${rounded.toLocaleString('en-US')}`;
}
