import {
  RaidBoss,
  RaidDifficulty,
  RaidItem,
  RaidKillDetails,
  RaidLogsIndex,
  RaidLootDropEntry,
  RaidLootEncounterEntry,
  RaidLootFile
} from './raid-logs.types';
import { LootType, lootType } from './raid-loot-items';

export const RAID_LOOT_PATH = 'assets/data/raid-loot.snapshot.json';

export const RAID_LOOT_VERSION = 1;

export interface LootLog {
  realm: string;
  logId: number;
}

export interface LootPeak extends LootLog {
  count: number;
}

export interface LootEncounter {
  boss: RaidBoss;
  difficulty: RaidDifficulty;
  kills: number;
  raiders: number;
  haul?: LootPeak;
}

export interface LootDrop {
  encounter: LootEncounter;
  item: RaidItem;
  type?: LootType;
  dropped: number;
  killsWith: number;
  most: LootPeak;
  last: LootLog & { killedAt: number };
}

export interface LootData {
  encounters: LootEncounter[];
  drops: LootDrop[];
}

interface ItemCount {
  dropped: number;
  killsWith: number;
  most: LootPeak;
  last: RaidKillDetails;
}

function compareKills(a: RaidKillDetails, b: RaidKillDetails): number {
  return a.killedAt - b.killedAt || (a.realm < b.realm ? -1 : a.realm > b.realm ? 1 : 0) || a.logId - b.logId;
}

function countItems(kills: readonly RaidKillDetails[]): Map<number, ItemCount> {
  const counts = new Map<number, ItemCount>();
  for (const kill of kills) {
    const copies = new Map<number, number>();
    for (const id of kill.items) {
      copies.set(id, (copies.get(id) ?? 0) + 1);
    }
    for (const [id, count] of copies) {
      const peak = { count, realm: kill.realm, logId: kill.logId };
      const known = counts.get(id);
      counts.set(id, {
        dropped: (known?.dropped ?? 0) + count,
        killsWith: (known?.killsWith ?? 0) + 1,
        most: known && known.most.count >= count ? known.most : peak,
        last: kill
      });
    }
  }
  return counts;
}

function biggestHaul(kills: readonly RaidKillDetails[]): LootPeak {
  let haul: LootPeak = { count: 0, realm: '', logId: 0 };
  for (const kill of kills) {
    const count = kill.items.filter(id => lootType(id) !== undefined).length;
    if (count > haul.count) {
      haul = { count, realm: kill.realm, logId: kill.logId };
    }
  }
  return haul;
}

export function buildLootSnapshot(kills: readonly RaidKillDetails[], generatedAt?: string): RaidLootFile {
  const counted = kills.filter(kill => kill.invalid === undefined).sort(compareKills);
  const bosses = [...new Set(counted.map(kill => kill.boss))].sort((a, b) => a.index - b.index);
  const difficulties = [...new Set(counted.map(kill => kill.difficulty))].sort((a, b) => a.id - b.id);

  const encounters: RaidLootEncounterEntry[] = [];
  const drops: RaidLootDropEntry[] = [];
  bosses.forEach((boss, bossAt) => difficulties.forEach((difficulty, difficultyAt) => {
    const bossKills = counted.filter(kill => kill.boss === boss && kill.difficulty === difficulty);
    if (!bossKills.length) {
      return;
    }

    const haul = biggestHaul(bossKills);
    const raiders = bossKills.reduce((sum, kill) => sum + kill.members.length, 0);
    const encounter = encounters.push([bossAt, difficultyAt, bossKills.length, raiders, haul.count, haul.realm, haul.logId]) - 1;
    for (const [id, { dropped, killsWith, most, last }] of [...countItems(bossKills)].sort(([a], [b]) => a - b)) {
      drops.push([
        encounter, id, dropped, killsWith,
        most.count, most.realm, most.logId,
        last.realm, last.logId, Math.round(last.killedAt / 1000)
      ]);
    }
  }));

  return {
    version: RAID_LOOT_VERSION,
    ...(generatedAt === undefined ? {} : { generatedAt }),
    bosses: bosses.map(boss => boss.slug),
    difficulties: difficulties.map(difficulty => difficulty.slug),
    encounters,
    drops
  };
}

export function decodeLootSnapshot(
  file: RaidLootFile,
  index: Pick<RaidLogsIndex, 'bosses' | 'difficulties' | 'items'>
): LootData {
  const encounters = file.encounters.map(([bossAt, difficultyAt, kills, raiders, count, realm, logId]): LootEncounter | undefined => {
    const boss = index.bosses.find(entry => entry.slug === file.bosses[bossAt]);
    const difficulty = index.difficulties.find(entry => entry.slug === file.difficulties[difficultyAt]);
    return boss && difficulty
      ? { boss, difficulty, kills, raiders, ...(count > 0 ? { haul: { count, realm, logId } } : {}) }
      : undefined;
  });

  const drops = file.drops.flatMap(([encounterAt, id, dropped, killsWith, most, mostRealm, mostLogId, realm, logId, killedAt]): LootDrop[] => {
    const encounter = encounters[encounterAt];
    return encounter
      ? [{
        encounter,
        item: index.items.get(id) ?? { id, name: `Item ${id}`, quality: 1, icon: '' },
        type: lootType(id),
        dropped,
        killsWith,
        most: { count: most, realm: mostRealm, logId: mostLogId },
        last: { realm, logId, killedAt: killedAt * 1000 }
      }]
      : [];
  });

  return { encounters: encounters.filter(encounter => encounter !== undefined), drops };
}
