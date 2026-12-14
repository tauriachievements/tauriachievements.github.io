import { AffixWeekSpan, MythicPlusDungeon, MythicPlusRun, keystoneUpgrades, weekIndexAt } from './mythic-plus';

type ActivityRun = Pick<MythicPlusRun, 'dungeon' | 'keyLevel' | 'clearTimeSeconds' | 'completedAt' | 'affixes' | 'week' | 'roster'>;

export type DungeonTimers = ReadonlyMap<string, number>;

export function dungeonTimers(dungeons: readonly Pick<MythicPlusDungeon, 'id' | 'timerSeconds'>[]): DungeonTimers {
  return new Map(dungeons.map(dungeon => [dungeon.id, dungeon.timerSeconds]));
}

export function isTimed(run: Pick<MythicPlusRun, 'dungeon' | 'clearTimeSeconds'>, timers: DungeonTimers): boolean {
  return keystoneUpgrades(run.clearTimeSeconds, timers.get(run.dungeon) ?? 0) > 0;
}

export type LevelBand = 'low' | 'mid' | 'high';

export const LEVEL_BANDS: ReadonlyArray<{ band: LevelBand; label: string }> = [
  { band: 'low', label: '+2 to +9' },
  { band: 'mid', label: '+10 to +14' },
  { band: 'high', label: '+15 and up' }
];

export function levelBand(keyLevel: number): LevelBand {
  return keyLevel >= 15 ? 'high' : keyLevel >= 10 ? 'mid' : 'low';
}

export interface DayActivity {
  day: string;
  total: number;
  low: number;
  mid: number;
  high: number;
  timed: number;
  depleted: number;
  week: number;
}

export function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function runsPerDay(runs: readonly ActivityRun[], timers: DungeonTimers, weeks: readonly AffixWeekSpan[] = []): DayActivity[] {
  if (runs.length === 0) {
    return [];
  }

  const byDay = new Map<string, DayActivity>();
  let first = Infinity;
  let last = -Infinity;
  const emptyDay = (day: string): DayActivity => ({ day, total: 0, low: 0, mid: 0, high: 0, timed: 0, depleted: 0, week: -1 });

  for (const run of runs) {
    const at = Date.parse(run.completedAt);
    first = Math.min(first, at);
    last = Math.max(last, at);
    const key = localDay(new Date(at));
    const day = byDay.get(key) ?? emptyDay(key);
    day.total++;
    day[levelBand(run.keyLevel)]++;
    if (isTimed(run, timers)) {
      day.timed++;
    } else {
      day.depleted++;
    }
    byDay.set(key, day);
  }

  const days: DayActivity[] = [];
  const cursor = new Date(first);
  cursor.setHours(12, 0, 0, 0);
  const end = localDay(new Date(last));
  for (;;) {
    const key = localDay(cursor);
    const day = byDay.get(key) ?? emptyDay(key);
    day.week = weekIndexAt(weeks, cursor.getTime());
    days.push(day);
    if (key === end) {
      break;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export interface DungeonActivity {
  dungeon: MythicPlusDungeon;
  runs: number;
  timed: number;
  depleted: number;
  highestTimed: number;
  fortified: number;
  tyrannical: number;
  highestFortified: number;
  highestTyrannical: number;
}

export function runsPerDungeon(runs: readonly ActivityRun[], dungeons: readonly MythicPlusDungeon[]): DungeonActivity[] {
  const timers = dungeonTimers(dungeons);
  const rows = new Map(dungeons.map(dungeon => [dungeon.id, {
    dungeon, runs: 0, timed: 0, depleted: 0, highestTimed: 0, fortified: 0, tyrannical: 0, highestFortified: 0, highestTyrannical: 0
  } as DungeonActivity]));

  for (const run of runs) {
    const row = rows.get(run.dungeon);
    if (!row) {
      continue;
    }
    row.runs++;
    const timed = isTimed(run, timers);
    if (timed) {
      row.timed++;
      row.highestTimed = Math.max(row.highestTimed, run.keyLevel);
    } else {
      row.depleted++;
    }
    if (run.week === 'fortified') {
      row.fortified++;
      row.highestFortified = timed ? Math.max(row.highestFortified, run.keyLevel) : row.highestFortified;
    } else {
      row.tyrannical++;
      row.highestTyrannical = timed ? Math.max(row.highestTyrannical, run.keyLevel) : row.highestTyrannical;
    }
  }

  return [...rows.values()].sort((a, b) => b.runs - a.runs);
}

export interface LevelActivity {
  level: number;
  runs: number;
  timed: number;
  depleted: number;
  fortified: number;
  tyrannical: number;
}

export function keyLevelSpread(runs: readonly ActivityRun[], timers: DungeonTimers): LevelActivity[] {
  if (runs.length === 0) {
    return [];
  }

  let low = runs[0].keyLevel;
  let high = low;
  for (const run of runs) {
    low = Math.min(low, run.keyLevel);
    high = Math.max(high, run.keyLevel);
  }
  const rows: LevelActivity[] = [];
  for (let level = low; level <= high; level++) {
    rows.push({ level, runs: 0, timed: 0, depleted: 0, fortified: 0, tyrannical: 0 });
  }

  for (const run of runs) {
    const row = rows[run.keyLevel - low];
    row.runs++;
    if (isTimed(run, timers)) {
      row.timed++;
    } else {
      row.depleted++;
    }
    row[run.week]++;
  }
  return rows;
}

export interface WeekActivity {
  week: AffixWeekSpan;
  runs: number;
  timed: number;
  highestTimed: number;
  players: number;
  firstRun: number;
  lastRun: number;
}

export function weekSummaries(runs: readonly ActivityRun[], timers: DungeonTimers, weeks: readonly AffixWeekSpan[]): WeekActivity[] {
  const rows = weeks.map(week => ({
    week, runs: 0, timed: 0, highestTimed: 0, players: new Set<string>(), firstRun: Infinity, lastRun: -Infinity
  }));

  for (const run of runs) {
    const at = Date.parse(run.completedAt);
    const row = rows[weekIndexAt(weeks, at)];
    if (!row) {
      continue;
    }
    row.runs++;
    row.firstRun = Math.min(row.firstRun, at);
    row.lastRun = Math.max(row.lastRun, at);
    if (isTimed(run, timers)) {
      row.timed++;
      row.highestTimed = Math.max(row.highestTimed, run.keyLevel);
    }
    for (const member of run.roster) {
      row.players.add(`${member.name}-${member.realm}`);
    }
  }

  return rows.map(row => ({ ...row, players: row.players.size }));
}

export function countTicks(max: number, targetSteps = 4): number[] {
  if (!(max > 0)) {
    return [0, 1];
  }

  const rough = max / targetSteps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(factor => factor * power).find(value => value >= rough) ?? 10 * power;
  const ticks: number[] = [];
  for (let value = 0; value < max + step; value += step) {
    ticks.push(value);
    if (value >= max) {
      break;
    }
  }
  return ticks;
}
