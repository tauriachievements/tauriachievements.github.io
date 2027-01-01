import { MythicPlusDungeon } from './mythic-plus';
import { KeyTimeOrder } from './mythic-plus-key-lists';
import { RecordRun, compareFinish } from './mythic-plus-records';

export interface KeyClear<T> {
  dungeon: MythicPlusDungeon;
  run?: T;
}

export interface KeyLevelClears<T> {
  level: number;
  clears: KeyClear<T>[];
}

export function keyTimesByLevel<T extends RecordRun>(
  runs: readonly T[],
  dungeons: readonly MythicPlusDungeon[],
  order: KeyTimeOrder
): KeyLevelClears<T>[] {
  const listed = new Set(dungeons.map(dungeon => dungeon.id));
  const levels = new Map<number, Map<string, T>>();
  for (const run of runs) {
    if (!listed.has(run.dungeon)) {
      continue;
    }

    let clears = levels.get(run.keyLevel);
    if (!clears) {
      clears = new Map();
      levels.set(run.keyLevel, clears);
    }
    const current = clears.get(run.dungeon);
    if (!current || compareTimes(run, current, order) < 0) {
      clears.set(run.dungeon, run);
    }
  }

  return [...levels]
    .sort(([a], [b]) => b - a)
    .map(([level, runsByDungeon]) => ({
      level,
      clears: dungeons
        .map(dungeon => ({ dungeon, run: runsByDungeon.get(dungeon.id) }))
        .sort((a, b) => Number(!a.run) - Number(!b.run))
    }));
}

function compareTimes(a: RecordRun, b: RecordRun, order: KeyTimeOrder): number {
  const faster = a.clearTimeSeconds - b.clearTimeSeconds;
  return (order === 'slowest' ? -faster : faster) || compareFinish(a, b);
}
