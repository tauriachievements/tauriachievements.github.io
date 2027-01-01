import { formatNumber } from '@angular/common';
import { countTicks, dungeonTimers, isTimed, localDay } from './mythic-plus-activity';
import {
  formatKeyLevel,
  MythicPlusAffix,
  MythicPlusDungeon,
  MythicPlusIndex,
  MythicPlusMember,
  MythicPlusRun,
  PlayerScore,
  ScopeRank,
  characterKey,
  compareRuns,
  currentPlayers,
  foldedMemberName,
  hasScanChanges,
  isBetterRun,
  latestFirst,
  splitScore,
  standingChanges,
  WeekBests
} from './mythic-plus';
import { MemberView, RunSort, RunSortKey, toMemberView } from './mythic-plus-views';
import { realmSlug } from '../../game/wow';
import { dateLabel } from '../../shared/date-format';
import { SearchSuggestion, searchByName } from '../../shared/search-suggestions';

type Character = Pick<MythicPlusMember, 'name' | 'realm'>;

export function characterParam(character: Character): string {
  return `${character.name}-${character.realm}`;
}

export function parseCharacterParam(value: string | null | undefined): Character | undefined {
  const split = value?.lastIndexOf('-') ?? -1;
  if (!value || split <= 0 || split === value.length - 1) {
    return undefined;
  }

  return { name: value.slice(0, split), realm: value.slice(split + 1) };
}

export function findCharacters<T extends Character>(candidates: readonly T[], realm: string, name: string): T[] {
  const wantedRealm = realmSlug(realm);
  const onRealm = candidates.filter(candidate => realmSlug(candidate.realm) === wantedRealm);
  const exact = onRealm.filter(candidate => candidate.name === name);
  if (exact.length) {
    return exact;
  }

  const folded = foldCase(name);
  return onRealm.filter(candidate => foldCase(candidate.name) === folded);
}

const affixSlug = (affix: MythicPlusAffix) => affix.name.toLowerCase();

export function affixesParam(affixes: readonly MythicPlusAffix[]): string | null {
  return affixes.map(affixSlug).join(',') || null;
}

export type AffixPairs = ReadonlyMap<number, ReadonlySet<number>>;

export function affixPairs(runs: readonly Pick<MythicPlusRun, 'affixes'>[]): AffixPairs {
  const pairs = new Map<number, Set<number>>();
  for (const { affixes } of runs) {
    for (const first of affixes) {
      let seconds = pairs.get(first);
      if (!seconds) {
        seconds = new Set();
        pairs.set(first, seconds);
      }
      for (const second of affixes) {
        if (second !== first) {
          seconds.add(second);
        }
      }
    }
  }
  return pairs;
}

export function pairedAffixes(
  affixes: readonly MythicPlusAffix[],
  pairs: AffixPairs,
  first: MythicPlusAffix | undefined
): MythicPlusAffix[] {
  const seconds = first && pairs.get(first.id);
  return seconds ? affixes.filter(affix => seconds.has(affix.id)) : [];
}

export function parsePickedAffixes(
  value: string | null | undefined,
  affixes: readonly MythicPlusAffix[],
  pairs: AffixPairs
): MythicPlusAffix[] {
  const [first, second] = (value?.toLowerCase().split(',') ?? [])
    .flatMap(slug => affixes.find(affix => affixSlug(affix) === slug) ?? []);
  if (!first) {
    return [];
  }

  return second && pairedAffixes(affixes, pairs, first).includes(second) ? [first, second] : [first];
}

export function runsWithAffixes(runs: readonly MythicPlusRun[], affixes: readonly MythicPlusAffix[]): MythicPlusRun[] {
  return runs.filter(run => affixes.every(affix => run.affixes.includes(affix.id)));
}

const RUN_COMPARERS: Readonly<Record<RunSortKey, (a: MythicPlusRun, b: MythicPlusRun) => number>> = {
  rank: compareRuns,
  score: compareRuns,
  level: (a, b) => b.keyLevel - a.keyLevel || compareRuns(a, b),
  time: (a, b) => a.clearTimeSeconds - b.clearTimeSeconds || compareRuns(a, b),
  completed: latestFirst
};

export function sortRuns(runs: readonly MythicPlusRun[], sort: RunSort): MythicPlusRun[] {
  const compare = RUN_COMPARERS[sort.key];
  const ordered = (list: readonly MythicPlusRun[]) =>
    [...list].sort((a, b) => sort.reversed ? compare(b, a) : compare(a, b));
  return sort.key === 'completed'
    ? ordered(runs)
    : [...ordered(runs.filter(run => !run.invalid)), ...ordered(runs.filter(run => run.invalid))];
}

export interface CharacterLink {
  key: string;
  member: MemberView;
  score: number;
}

export function searchCharacters(
  ranking: readonly PlayerScore[],
  query: string,
  { limit }: { limit: number }
): CharacterLink[] {
  return searchByName(ranking, query, limit, player => foldedMemberName(player.member))
    .map(toCharacterLink);
}

export function toCharacterLink(player: PlayerScore): CharacterLink {
  return { key: player.key, member: toMemberView(player.member), score: player.score };
}

export function characterSuggestion({ key, member, score }: CharacterLink, locale: string): SearchSuggestion {
  return {
    key,
    link: member.profileLink,
    name: member.name,
    color: member.color,
    icon: member.classIcon,
    iconLabel: member.className,
    detail: member.realm,
    value: formatNumber(score, locale, '1.0-1')
  };
}

export function formatTopPercent({ rank, total }: ScopeRank): string {
  if (!(total > 0)) {
    return '';
  }

  const tenths = Math.max(1, Math.ceil((rank * 1000) / total));
  return tenths < 100 ? `top ${(tenths / 10).toFixed(1)}%` : `top ${Math.ceil(tenths / 10)}%`;
}

export function pageOfRank(rank: number, pageSize: number): number {
  return Math.max(1, Math.ceil(rank / pageSize));
}

type RankedRunFields = Pick<MythicPlusRun, 'id' | 'dungeon' | 'score' | 'clearTimeSeconds'>;

export interface DungeonRank {
  rank: number;
  total: number;
}

export function dungeonRanks(
  runs: readonly RankedRunFields[],
  targets: Iterable<RankedRunFields>
): Map<string, DungeonRank> {
  const byDungeon = new Map<string, Array<{ run: RankedRunFields; ahead: number; total: number }>>();
  for (const run of targets) {
    const entries = byDungeon.get(run.dungeon) ?? [];
    entries.push({ run, ahead: 0, total: 0 });
    byDungeon.set(run.dungeon, entries);
  }

  for (const run of runs) {
    for (const entry of byDungeon.get(run.dungeon) ?? []) {
      entry.total++;
      if (compareRuns(run, entry.run) < 0) {
        entry.ahead++;
      }
    }
  }

  const ranks = new Map<string, DungeonRank>();
  for (const entries of byDungeon.values()) {
    for (const { run, ahead, total } of entries) {
      ranks.set(run.id, { rank: ahead + 1, total });
    }
  }
  return ranks;
}

export function dungeonRankLabel({ rank, total }: DungeonRank, dungeonName: string): string {
  const count = (value: number) => value.toLocaleString('en-GB');
  return `Rank ${count(rank)} of ${count(total)} ${dungeonName} ${total === 1 ? 'run' : 'runs'} this season`;
}

export interface ScoreDay {
  day: string;
  score: number;
  gained: number;
  runs: number;
}

type ReplayedRun = Pick<MythicPlusRun, 'dungeon' | 'score' | 'completedAt' | 'week'>;

export function scoreOverTime(runs: readonly ReplayedRun[], from: number, to: number): ScoreDay[] {
  if (!(from <= to)) {
    return [];
  }

  const replay = runs
    .map(run => ({ run, at: Date.parse(run.completedAt) }))
    .sort((a, b) => a.at - b.at);
  const best = new Map<string, WeekBests<ReplayedRun>>();
  const days: ScoreDay[] = [];
  const end = localDay(new Date(to));
  const cursor = new Date(from);
  cursor.setHours(12, 0, 0, 0);
  let next = 0;
  let score = 0;

  for (;;) {
    const day = localDay(cursor);
    let finished = 0;
    while (next < replay.length && localDay(new Date(replay[next].at)) <= day) {
      const { run } = replay[next++];
      const bests = best.get(run.dungeon) ?? {};
      if (run.score > (bests[run.week]?.score ?? -Infinity)) {
        bests[run.week] = run;
      }
      best.set(run.dungeon, bests);
      finished++;
    }

    const rounded = splitScore(best.values());
    days.push({ day, score: rounded, gained: Math.round((rounded - score) * 10) / 10, runs: finished });
    score = rounded;

    if (day >= end) {
      break;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return days;
}

export interface Teammate {
  key: string;
  member: MythicPlusMember;
  runs: number;
  bestRun: MythicPlusRun;
}

export function frequentTeammates(runs: readonly MythicPlusRun[], key: string, limit: number): Teammate[] {
  const teammates = new Map<string, Teammate>();
  for (const run of runs) {
    if (!run.roster.some(member => characterKey(member) === key)) {
      continue;
    }

    for (const member of run.roster) {
      const teammateKey = characterKey(member);
      if (teammateKey === key) {
        continue;
      }

      const teammate = teammates.get(teammateKey);
      if (!teammate) {
        teammates.set(teammateKey, { key: teammateKey, member, runs: 1, bestRun: run });
      } else {
        teammate.runs++;
        if (isBetterRun(run, teammate.bestRun)) {
          teammate.bestRun = run;
          teammate.member = member;
        }
      }
    }
  }

  return [...teammates.values()]
    .sort((a, b) =>
      b.runs - a.runs
      || b.bestRun.score - a.bestRun.score
      || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, Math.max(0, limit));
}

export interface SpecPlayed {
  class: number;
  spec: string;
  runs: number;
}

export function specsPlayed(runs: readonly MythicPlusRun[], key: string): SpecPlayed[] {
  const specs = new Map<string, SpecPlayed>();
  for (const run of runs) {
    const member = run.roster.find(entry => characterKey(entry) === key);
    if (!member) {
      continue;
    }

    const played = specs.get(member.spec);
    if (played) {
      played.runs++;
    } else {
      specs.set(member.spec, { class: member.class, spec: member.spec, runs: 1 });
    }
  }

  return [...specs.values()].sort((a, b) =>
    b.runs - a.runs
    || (a.spec < b.spec ? -1 : a.spec > b.spec ? 1 : 0));
}

function foldCase(value: string): string {
  return value.normalize('NFC').toLocaleLowerCase();
}

export interface ProfileScanChange {
  score?: number;
  rank?: number;
  isNew: boolean;
}

export function profileScanChange(index: MythicPlusIndex | undefined, key: string | undefined): ProfileScanChange | undefined {
  if (!hasScanChanges(index) || !key) {
    return undefined;
  }

  const change = standingChanges(index).get(key);
  if (change) {
    return { score: change.score, rank: change.rank, isNew: false };
  }

  return currentPlayers(index).some(entry => characterKey({ name: entry[0], realm: entry[1] }) === key)
    ? { isNew: true }
    : undefined;
}

export function rankChangeLabel(change: number): string {
  return change > 0
    ? `Climbed ${change.toLocaleString('en-US')} ${change === 1 ? 'rank' : 'ranks'} since the last scan`
    : change < 0
      ? `Fell ${Math.abs(change).toLocaleString('en-US')} ${change === -1 ? 'rank' : 'ranks'} since the last scan`
      : 'Rank unchanged since the last scan';
}

export function scoreChangeLabel(change: number): string {
  return change > 0
    ? `+${formatScore(change)} score since the last scan`
    : change < 0
      ? `−${formatScore(Math.abs(change))} score since the last scan`
      : '0 score since the last scan';
}

const percentOf = (part: number, whole: number) => whole > 0 ? (part / whole) * 100 : 0;
const formatScore = (score: number) => score.toLocaleString('en-GB', { maximumFractionDigits: 1 });

export interface ProfileStat {
  label: string;
  value: string;
}

export function runSummary(
  runs: readonly Pick<MythicPlusRun, 'dungeon' | 'clearTimeSeconds' | 'keyLevel'>[],
  dungeons: readonly Pick<MythicPlusDungeon, 'id' | 'timerSeconds'>[]
): ProfileStat[] {
  const timers = dungeonTimers(dungeons);
  const timed = runs.filter(run => isTimed(run, timers));
  const highest = Math.max(0, ...timed.map(run => run.keyLevel));
  return [
    { label: 'Runs', value: runs.length.toLocaleString('en-GB') },
    { label: 'In time', value: `${Math.round(percentOf(timed.length, runs.length))}%` },
    { label: 'Highest timed key', value: formatKeyLevel(highest) }
  ];
}

export function runTimeSpan(runs: readonly Pick<MythicPlusRun, 'completedAt'>[]): { first: number; last: number } {
  let first = Infinity;
  let last = -Infinity;
  for (const run of runs) {
    const at = Date.parse(run.completedAt);
    first = Math.min(first, at);
    last = Math.max(last, at);
  }
  return { first, last };
}

export interface ScoreChart {
  viewBox: string;
  line: string;
  area: string;
  gridlines: Array<{ value: string; position: number }>;
  labels: Array<{ label: string; position: number }>;
  ariaLabel: string;
}

const CHART_GRID_STEPS = 3;

export function scoreChart(days: readonly ScoreDay[], maxLabels: number): ScoreChart | undefined {
  if (!days.length) {
    return undefined;
  }

  const ticks = countTicks(Math.max(0, ...days.map(day => day.score)), CHART_GRID_STEPS);
  const top = ticks[ticks.length - 1];
  const last = days.length - 1;
  const width = Math.max(1, last);
  const heights = days.map(day => (100 - percentOf(day.score, top)).toFixed(2));
  const line = (last === 0 ? [`0,${heights[0]}`, `1,${heights[0]}`] : heights.map((height, index) => `${index},${height}`)).join(' ');

  const dayLabel = ({ day }: ScoreDay) => dateLabel(day, 'day');
  const labelCount = Math.max(1, Math.min(maxLabels, days.length));
  const labelled = [...new Set(Array.from({ length: labelCount }, (_, step) =>
    labelCount === 1 ? 0 : Math.round((step * last) / (labelCount - 1))))];

  const [first, final] = [days[0], days[last]];
  return {
    viewBox: `0 0 ${width} 100`,
    line,
    area: `0,100 ${line} ${width},100`,
    gridlines: ticks.map(value => ({ value: value.toLocaleString('en-GB'), position: percentOf(value, top) })),
    labels: labelled.map(index => ({
      label: dayLabel(days[index]),
      position: last === 0 ? 0 : (index / last) * 100
    })),
    ariaLabel: last === 0
      ? `Score over the season: ${formatScore(first.score)} on ${dayLabel(first)}`
      : `Score over the season, from ${formatScore(first.score)} on ${dayLabel(first)} to ${formatScore(final.score)} on ${dayLabel(final)}`
  };
}
