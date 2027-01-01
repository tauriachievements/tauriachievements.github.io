import { Params } from '@angular/router';
import { getArmoryUrl } from '../../game/armory';
import { getClassIconPath } from '../../game/classIconHelper';
import { getRaceIconPath } from '../../game/raceIconHelper';
import { getClassColor } from '../../game/class-colors';
import {
  MythicPlusAffix,
  MythicPlusDungeon,
  MythicPlusMember,
  MythicPlusRun,
  PlayerScore,
  WEEK_LABELS,
  WEEK_TYPES,
  WeekBests,
  WeekType,
  bestOfWeeks,
  characterKey,
  formatTimerDelta,
  isBetterRun,
  keyPoints,
  keystoneUpgrades,
  runScoreColor,
  ScoreColors,
  sortRoster,
  upgradeCutoffs,
  weekBestTotals
} from './mythic-plus';
import { GuildScore, guildLadderLink, guildOf } from './mythic-plus-guild';
import { RUN_VIDEOS, RunVideo, runVideoUrl } from './mythic-plus-videos';
import { CLASS_NAMES, RACE_NAMES } from '../../game/wow';
import { specIconFor } from '../../game/wow-specs';
import { formatClock, formatDuration } from '../../shared/time-format';
import { mythicPlusProfileLink } from '../../core/page-links';

export const MYTHIC_PLUS_CARDS_QUERY = '(max-width: 900px)';

export const MYTHIC_PLUS_PAGE_SIZE = 50;
export const MYTHIC_PLUS_CARDS_PAGE_SIZE = 25;

export interface MemberView extends MythicPlusMember {
  color: string;
  className: string;
  armoryUrl: string;
  profileLink: string[];
  guildLink?: string[];
  classIcon: string;
  raceIcon: string;
  raceName: string;
  specIcon?: string;
}

export interface CutoffView {
  upgrades: number;
  time: string;
}

export type RunSortKey = 'rank' | 'level' | 'time' | 'score' | 'completed';

export interface RunSort {
  key: RunSortKey;
  reversed: boolean;
}

const RUN_SORT_LABELS: Readonly<Record<RunSortKey, readonly [first: string, reversed: string]>> = {
  rank: ['Best rank first', 'Worst rank first'],
  level: ['Highest key first', 'Lowest key first'],
  time: ['Fastest first', 'Slowest first'],
  score: ['Highest score first', 'Lowest score first'],
  completed: ['Newest first', 'Oldest first']
};

const ASCENDING_RUN_SORTS: readonly RunSortKey[] = ['rank', 'time'];

export function runSortLabel({ key, reversed }: RunSort): string {
  return RUN_SORT_LABELS[key][reversed ? 1 : 0];
}

export function runAriaSort({ key, reversed }: RunSort): 'ascending' | 'descending' {
  return ASCENDING_RUN_SORTS.includes(key) === reversed ? 'descending' : 'ascending';
}

export function nextRunSort(current: RunSort, key: RunSortKey): RunSort {
  return { key, reversed: current.key === key && !current.reversed };
}

export interface RunView {
  id: string;
  dungeon: MythicPlusDungeon;
  keyLevel: number;
  upgrades: number;
  clearTime: string;
  clearClock: string;
  timerClock: string;
  timerDelta: string;
  timerPercent: number;
  cutoffs: CutoffView[];
  score: number;
  points: number;
  color: string;
  completedAt: string;
  affixes: MythicPlusAffix[];
  tanks: MemberView[];
  healers: MemberView[];
  dps: MemberView[];
  roster: MemberView[];
  invalid?: string;
  video?: string;
}

export interface RunRow extends RunView {
  rank: number;
}

const SEPARATOR_WIDTH = .5;

export function rankWidth(rows: readonly Pick<RunRow, 'rank' | 'invalid'>[]): number {
  let widest = 1;
  for (const row of rows) {
    if (row.invalid === undefined && row.rank > widest) {
      widest = row.rank;
    }
  }
  const digits = String(widest).length;
  return digits + Math.floor((digits - 1) / 3) * SEPARATOR_WIDTH;
}

export interface BestRunCell {
  dungeon: MythicPlusDungeon;
  week: WeekType;
  keyLevel: number;
  timed: boolean;
  upgrades: number;
  clearTime: string;
  score: number;
  raisedScore: boolean;
  previousBest?: PreviousBest;
  weeks: WeekKey[];
}

export interface PreviousBest {
  keyLevel: number;
  timed: boolean;
  points: number;
}

export interface WeekKey extends PreviousBest {
  week: WeekType;
  raisedScore: boolean;
  previousBest?: PreviousBest;
}

export function weekKey(best: BestRunCell | undefined, week: WeekType): WeekKey | undefined {
  return best?.weeks.find(key => key.week === week);
}

export function keyLabel({ keyLevel, timed, points }: PreviousBest): string {
  return `+${keyLevel}${timed ? '' : ' over time'} (${points.toLocaleString('en-GB', { maximumFractionDigits: 1 })} points)`;
}

export function bestRunTitle(best: BestRunCell | undefined): string {
  return best
    ? [
      best.dungeon.name,
      ...best.weeks.map(key => `${WEEK_LABELS[key.week]} ${keyLabel(key)}${key.raisedScore ? `, ${raisedScoreLabel(key)}` : ''}`)
    ].join(' · ')
    : '';
}

export function raisedScoreLabel(best: Pick<BestRunCell, 'week' | 'previousBest'>): string {
  const week = WEEK_LABELS[best.week];
  const previous = best.previousBest;
  return `raised the score since the last scan, ${previous
    ? `previous ${week} best ${keyLabel(previous)}`
    : `first ${week} key in this dungeon`}`;
}

export interface ScoreGain {
  since: string;
  earlierBests: ReadonlyMap<string, Readonly<WeekBests>>;
}

export interface PlayerRow {
  key: string;
  rank: number;
  member: MemberView;
  score: number;
  color: string;
  change?: { score: number; rank?: number };
  newSinceLastScan?: boolean;
  overall?: { rank: number; queryParams: Params };
  bests: Array<BestRunCell | undefined>;
}

export interface GuildRow {
  key: string;
  rank: number;
  name: string;
  realm: string;
  link?: string[];
  score: number;
  color: string;
  runs: number;
  timedRuns: number;
  topKey?: TopKeyCell;
  bests: Array<BestRunCell | undefined>;
}

export interface TopKeyCell {
  dungeon: MythicPlusDungeon;
  keyLevel: number;
  upgrades: number;
  clearTime: string;
}

export interface GuildRowContext {
  columns: readonly MythicPlusDungeon[];
  dungeons: ReadonlyMap<string, MythicPlusDungeon>;
  color: (score: number) => string;
  withMembers: ReadonlySet<string>;
}

export function toGuildRow(guild: GuildScore, rank: number, context: GuildRowContext): GuildRow {
  const topDungeon = guild.topKey && context.dungeons.get(guild.topKey.dungeon);
  return {
    key: guild.key,
    rank,
    name: guild.guild.name,
    realm: guild.guild.realm,
    ...(context.withMembers.has(guild.key) ? { link: guildLadderLink(guild.guild) } : {}),
    score: guild.score,
    color: context.color(guild.score),
    runs: guild.runs,
    timedRuns: guild.timedRuns,
    ...(guild.topKey && topDungeon ? {
      topKey: {
        dungeon: topDungeon,
        keyLevel: guild.topKey.keyLevel,
        upgrades: keystoneUpgrades(guild.topKey.clearTimeSeconds, topDungeon.timerSeconds),
        clearTime: formatDuration(guild.topKey.clearTimeSeconds)
      }
    } : {}),
    bests: bestRunCells(guild, context.columns)
  };
}

export function toMemberView(member: MythicPlusMember): MemberView {
  const guild = guildOf(member);
  return {
    ...member,
    color: getClassColor(member.class) ?? '#e0e0e0',
    className: CLASS_NAMES[member.class] ?? 'Unknown',
    armoryUrl: getArmoryUrl(member.name, member.realm),
    profileLink: mythicPlusProfileLink(member),
    guildLink: guild && guildLadderLink(guild),
    classIcon: getClassIconPath(member.class),
    raceIcon: getRaceIconPath(member.race, member.gender),
    raceName: RACE_NAMES[member.race] ?? 'Unknown race',
    specIcon: specIconFor(member.class, member.spec)
  };
}

export function bestRunCells(
  player: Pick<PlayerScore, 'weekBests'>,
  dungeons: readonly MythicPlusDungeon[],
  gain?: ScoreGain
): Array<BestRunCell | undefined> {
  const raisedAfter = gain ? Date.parse(gain.since) : Infinity;
  return dungeons.map(dungeon => {
    const bests = player.weekBests.get(dungeon.id) ?? {};
    const run = bestOfWeeks(bests);
    if (!run) {
      return undefined;
    }

    const keyOf = (key: MythicPlusRun): PreviousBest => ({
      keyLevel: key.keyLevel,
      timed: keystoneUpgrades(key.clearTimeSeconds, dungeon.timerSeconds) > 0,
      points: keyPoints(key.score)
    });
    const upgrades = keystoneUpgrades(run.clearTimeSeconds, dungeon.timerSeconds);
    const raised = (key: MythicPlusRun) => Date.parse(key.completedAt) > raisedAfter;
    const previousOf = (key: MythicPlusRun) => {
      const previous = raised(key) ? gain?.earlierBests.get(dungeon.id)?.[key.week] : undefined;
      return previous && keyOf(previous);
    };
    return {
      dungeon,
      week: run.week,
      keyLevel: run.keyLevel,
      timed: upgrades > 0,
      upgrades,
      clearTime: formatDuration(run.clearTimeSeconds),
      score: run.score,
      raisedScore: raised(run),
      previousBest: previousOf(run),
      weeks: WEEK_TYPES.flatMap(week => {
        const key = bests[week];
        if (!key) {
          return [];
        }

        const previousBest = previousOf(key);
        return [{ week, ...keyOf(key), raisedScore: raised(key), ...(previousBest ? { previousBest } : {}) }];
      })
    };
  });
}

export type ScoreGainScope = 'overall' | 'filtered' | 'off';

export function viewScoreGain(player: Pick<PlayerScore, 'score'>, gain: ScoreGain | undefined): number | undefined {
  if (!gain) {
    return undefined;
  }

  const raised = Math.round((player.score - weekBestTotals(gain.earlierBests).score) * 10) / 10;
  return raised > 0 ? raised : undefined;
}

export function scoreGainMembers(
  players: readonly Pick<PlayerScore, 'key' | 'member'>[],
  changes: ReadonlyMap<string, { score: number }>,
  scope: ScoreGainScope
): MythicPlusMember[] {
  const checked = (key: string) => scope === 'overall'
    ? (changes.get(key)?.score ?? 0) > 0
    : scope === 'filtered' && changes.has(key);
  return players.filter(player => checked(player.key)).map(player => player.member);
}

export function scoreGains(
  runs: readonly MythicPlusRun[],
  players: readonly Pick<MythicPlusMember, 'name' | 'realm'>[],
  since: string | undefined,
  include?: (member: MythicPlusMember) => boolean
): Map<string, ScoreGain> {
  if (!since || !players.length) {
    return new Map();
  }

  const earlierBests = new Map(players.map(player => [characterKey(player), new Map<string, WeekBests>()]));
  const names = new Set(players.map(player => player.name));
  const cutoff = new Date(since).toISOString();
  for (const run of runs) {
    if (run.completedAt > cutoff) {
      continue;
    }

    for (const member of run.roster) {
      const bests = names.has(member.name) && (!include || include(member)) ? earlierBests.get(characterKey(member)) : undefined;
      if (!bests) {
        continue;
      }

      let dungeonBests = bests.get(run.dungeon);
      if (!dungeonBests) {
        dungeonBests = {};
        bests.set(run.dungeon, dungeonBests);
      }
      const best = dungeonBests[run.week];
      if (!best || isBetterRun(run, best)) {
        dungeonBests[run.week] = run;
      }
    }
  }

  return new Map([...earlierBests].map(([key, bests]) => [key, { since, earlierBests: bests }]));
}

export function toRunView(
  run: MythicPlusRun,
  dungeon: MythicPlusDungeon,
  affixes: ReadonlyMap<number, MythicPlusAffix>,
  colors: ScoreColors,
  videos: readonly RunVideo[] = RUN_VIDEOS
): RunView {
  const video = runVideoUrl(run, videos);
  const upgrades = keystoneUpgrades(run.clearTimeSeconds, dungeon.timerSeconds);
  const roster = sortRoster(run.roster).map(toMemberView);

  return {
    id: run.id,
    dungeon,
    keyLevel: run.keyLevel,
    upgrades,
    clearTime: formatDuration(run.clearTimeSeconds),
    clearClock: formatClock(run.clearTimeSeconds),
    timerClock: formatClock(dungeon.timerSeconds),
    timerDelta: formatTimerDelta(run.clearTimeSeconds, dungeon.timerSeconds),
    timerPercent: Math.min(100, (run.clearTimeSeconds / dungeon.timerSeconds) * 100),
    cutoffs: upgradeCutoffs(dungeon.timerSeconds)
      .map(cutoff => ({ upgrades: cutoff.upgrades, time: formatClock(cutoff.seconds) })),
    score: run.score,
    points: keyPoints(run.score),
    color: runScoreColor(run.score, colors),
    completedAt: run.completedAt,
    affixes: run.affixes
      .map(id => affixes.get(id))
      .filter((affix): affix is MythicPlusAffix => affix !== undefined)
      .sort((a, b) => a.level - b.level),
    tanks: roster.filter(member => member.role === 'tank'),
    healers: roster.filter(member => member.role === 'healer'),
    dps: roster.filter(member => member.role === 'dps'),
    roster,
    ...(run.invalid === undefined ? {} : { invalid: run.invalid }),
    ...(video === undefined ? {} : { video })
  };
}
