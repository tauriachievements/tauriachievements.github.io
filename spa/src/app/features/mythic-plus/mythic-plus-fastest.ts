import { MythicPlusDungeon } from './mythic-plus';
import { RecordRun, compareRecords } from './mythic-plus-records';

export interface FastestClear<T> {
  dungeon: MythicPlusDungeon;
  run?: T;
}

export interface FastestLevel<T> {
  level: number;
  clears: FastestClear<T>[];
}

export function fastestByLevel<T extends RecordRun>(
  runs: readonly T[],
  dungeons: readonly MythicPlusDungeon[]
): FastestLevel<T>[] {
  const listed = new Set(dungeons.map(dungeon => dungeon.id));
  const levels = new Map<number, Map<string, T>>();
  for (const run of runs) {
    if (!listed.has(run.dungeon)) {
      continue;
    }

    let fastest = levels.get(run.keyLevel);
    if (!fastest) {
      fastest = new Map();
      levels.set(run.keyLevel, fastest);
    }
    const current = fastest.get(run.dungeon);
    if (!current || compareRecords(run, current) < 0) {
      fastest.set(run.dungeon, run);
    }
  }

  return [...levels]
    .sort(([a], [b]) => b - a)
    .map(([level, fastest]) => ({
      level,
      clears: dungeons
        .map(dungeon => ({ dungeon, run: fastest.get(dungeon.id) }))
        .sort((a, b) => Number(!a.run) - Number(!b.run))
    }));
}
