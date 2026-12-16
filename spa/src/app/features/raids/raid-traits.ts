import { RaidBoss, RaidDifficulty, RaidKillDetails, RaidLogsIndex, RaidSpec, RaidTraitRowEntry, RaidTraitsFile } from './raid-logs.types';
import { PickSample, pickSamples } from './raid-analytics';
import { characterKey } from './raid-logs';

export const RAID_TRAITS_PATH = 'assets/data/raid-traits.snapshot.json';

export const RAID_TRAITS_VERSION = 1;

export const MIN_BASELINE_CHARACTERS = 5;

export interface TraitCharacter {
  name: string;
  realm: string;
  classId: number;
}

export interface TraitSample {
  character: TraitCharacter;
  key: string;
  spec: RaidSpec;
  boss: RaidBoss;
  difficulty: RaidDifficulty;
  itemLevel: number;
  traits: number;
  value: number;
  median: number;
  relative: number;
  realm: string;
  logId: number;
  killedAt: number;
}

export function median(values: readonly number[]): number {
  if (!values.length) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function encounterSlot(sample: Pick<PickSample, 'boss' | 'spec'>): string {
  return `${sample.boss.index}|${sample.spec.id}`;
}

function baselines(kills: readonly RaidKillDetails[]): Map<string, number> {
  const values = new Map<string, number[]>();
  for (const sample of pickSamples(kills, () => true)) {
    const slot = encounterSlot(sample);
    const list = values.get(slot);
    if (list) {
      list.push(sample.value);
    } else {
      values.set(slot, [sample.value]);
    }
  }
  return new Map([...values]
    .filter(([, list]) => list.length >= MIN_BASELINE_CHARACTERS)
    .map(([slot, list]) => [slot, median(list)]));
}

export function buildTraitSnapshot(kills: readonly RaidKillDetails[], generatedAt?: string): RaidTraitsFile {
  const byDifficulty = new Map<RaidDifficulty, RaidKillDetails[]>();
  for (const kill of kills) {
    if (kill.invalid !== undefined) {
      continue;
    }
    const list = byDifficulty.get(kill.difficulty);
    if (list) {
      list.push(kill);
    } else {
      byDifficulty.set(kill.difficulty, [kill]);
    }
  }

  const picked: Array<{ sample: PickSample; median: number }> = [];
  for (const difficultyKills of byDifficulty.values()) {
    const medians = baselines(difficultyKills);
    for (const sample of pickSamples(difficultyKills, member => member.traits !== undefined)) {
      const baseline = medians.get(encounterSlot(sample));
      if (baseline !== undefined) {
        picked.push({ sample, median: baseline });
      }
    }
  }

  const difficulties = [...new Set(picked.map(entry => entry.sample.kill.difficulty))].sort((a, b) => a.id - b.id);
  const bosses = [...new Set(picked.map(entry => entry.sample.boss))].sort((a, b) => a.index - b.index);
  const difficultyIndex = new Map(difficulties.map((difficulty, index) => [difficulty, index]));
  const bossIndex = new Map(bosses.map((boss, index) => [boss, index]));
  picked.sort((a, b) =>
    difficultyIndex.get(a.sample.kill.difficulty)! - difficultyIndex.get(b.sample.kill.difficulty)!
    || bossIndex.get(a.sample.boss)! - bossIndex.get(b.sample.boss)!
    || a.sample.spec.id - b.sample.spec.id
    || b.sample.value - a.sample.value
    || a.sample.key.localeCompare(b.sample.key));

  const players: RaidTraitsFile['players'] = [];
  const playerIndex = new Map<string, number>();
  const rows = picked.map(({ sample, median: baseline }): RaidTraitRowEntry => {
    const { character, kill, member } = sample;
    const playerKey = `${sample.key}|${character.classId}`;
    let player = playerIndex.get(playerKey);
    if (player === undefined) {
      player = players.length;
      playerIndex.set(playerKey, player);
      players.push([character.name, character.realm, character.classId]);
    }
    return [
      player,
      sample.spec.id,
      bossIndex.get(sample.boss)!,
      difficultyIndex.get(kill.difficulty)!,
      member.itemLevel,
      member.traits!,
      Math.round(sample.value),
      Math.round(baseline),
      kill.realm,
      kill.logId,
      Math.round(kill.killedAt / 1000)
    ];
  });

  return {
    version: RAID_TRAITS_VERSION,
    ...(generatedAt === undefined ? {} : { generatedAt }),
    bosses: bosses.map(boss => boss.slug),
    difficulties: difficulties.map(difficulty => difficulty.slug),
    players,
    rows
  };
}

export function decodeTraitSnapshot(
  file: RaidTraitsFile,
  index: Pick<RaidLogsIndex, 'bosses' | 'difficulties' | 'specs'>
): TraitSample[] {
  const bosses = file.bosses.map(slug => index.bosses.find(boss => boss.slug === slug));
  const difficulties = file.difficulties.map(slug => index.difficulties.find(difficulty => difficulty.slug === slug));
  const characters = file.players.map(([name, realm, classId]): TraitCharacter => ({ name, realm, classId }));

  return file.rows.flatMap(([player, specId, bossAt, difficultyAt, itemLevel, traits, value, baseline, realm, logId, killedAt]) => {
    const character = characters[player];
    const spec = index.specs.get(specId);
    const boss = bosses[bossAt];
    const difficulty = difficulties[difficultyAt];
    if (!character || !spec || !boss || !difficulty || !(baseline > 0)) {
      return [];
    }
    return [{
      character,
      key: characterKey(character),
      spec,
      boss,
      difficulty,
      itemLevel,
      traits,
      value,
      median: baseline,
      relative: value / baseline,
      realm,
      logId,
      killedAt: killedAt * 1000
    }];
  });
}
