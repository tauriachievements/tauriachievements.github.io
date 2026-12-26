import { getClassColor } from '../../game/class-colors';
import { getClassIconPath } from '../../game/classIconHelper';
import { CLASS_NAMES } from '../../game/wow';
import { specById } from '../../game/wow-specs';
import { NO_VALUE } from '../../shared/missing-value';
import { pageCount, pageSlice } from '../../shared/pager';
import { signedChange } from '../../shared/scan-change';
import { formatClock } from '../../shared/time-format';
import { ArenaGame } from './arena-character';
import { ArenaHighlights, ClassMatchup, CompMatchup, CompMatchupGroup, CompStat, MapStat, RatingPoint, SpecStat } from './arena-character-stats';
import { ArenaBracket } from './arena-games';

export const ARENA_HISTORY_PAGE_SIZE = 10;

export const WEEKDAY_LABELS: readonly string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_NAMES: readonly string[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumSignificantDigits: 3 });

export function defaultArenaBracket(games: Readonly<Record<ArenaBracket, number>>): ArenaBracket {
  return games['3v3'] > games['2v2'] ? '3v3' : '2v2';
}

export function arenaCharacterUrlParams({ bracket, defaultBracket, page }: {
  readonly bracket: ArenaBracket;
  readonly defaultBracket: ArenaBracket;
  readonly page: number;
}): { bracket: string | null; page: string | null } {
  return {
    bracket: bracket === defaultBracket ? null : bracket,
    page: page > 1 ? String(page) : null
  };
}

export function formatCompact(value: number): string {
  return COMPACT.format(value);
}

export function streakLabel(streak: { readonly won: boolean; readonly length: number } | undefined): string {
  if (!streak) {
    return NO_VALUE;
  }
  const noun = streak.won ? (streak.length === 1 ? 'win' : 'wins') : (streak.length === 1 ? 'loss' : 'losses');
  return `${streak.length} ${noun}`;
}

export interface RatingChart {
  readonly polyline: string;
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  readonly low: number;
  readonly high: number;
}

export function ratingChart(points: readonly RatingPoint[]): RatingChart {
  const ratings = points.map(point => point.rating);
  const low = ratings.length > 0 ? Math.min(...ratings) : 0;
  const high = ratings.length > 0 ? Math.max(...ratings) : 0;
  const xs = points.map((_, index) => (points.length === 1 ? 50 : round((index / (points.length - 1)) * 100)));
  const ys = ratings.map(rating => (high === low ? 50 : round(94 - ((rating - low) / (high - low)) * 88)));
  return { polyline: xs.map((x, index) => `${x},${ys[index]}`).join(' '), xs, ys, low, high };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface MatchupGroupView extends WinRateRow {
  readonly lengths: string;
  readonly killingBlows: readonly { readonly icon: WinRateIcon | undefined; readonly share: number }[];
  readonly rows: readonly WinRateRow[];
  readonly best: WinRateRow | undefined;
  readonly worst: WinRateRow | undefined;
  readonly hidden: number;
}

export interface WinRateIcon {
  readonly src: string;
  readonly title: string;
}

export interface WinRateRow {
  readonly key: string;
  readonly label: string;
  readonly color?: string;
  readonly icons: readonly WinRateIcon[];
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly note?: string;
  readonly details?: string;
}

export function specTitle(specId: number): string {
  const spec = specById(specId);
  return spec ? `${spec.spec} ${CLASS_NAMES[spec.classId] ?? ''}`.trim() : 'Unknown spec';
}

export function specIcon(specId: number): WinRateIcon | undefined {
  const icon = specById(specId)?.icon;
  return icon ? { src: icon, title: specTitle(specId) } : undefined;
}

export function compRows(comps: readonly CompStat[]): WinRateRow[] {
  return comps.map(({ specs, games, wins, winRate }) => ({
    key: specs.join('+'),
    label: specs.map(specTitle).join(' + '),
    icons: specs.flatMap(spec => specIcon(spec) ?? []),
    games,
    wins,
    winRate
  }));
}

export function matchupGroupView(group: CompMatchupGroup, shown: number): MatchupGroupView {
  return {
    ...compRows([group])[0],
    lengths: lengthsLabel(group.averageWinSeconds, group.averageLossSeconds),
    killingBlows: group.killingBlows.map(({ spec, share }) => ({ icon: specIcon(spec), share })),
    rows: matchupRows(group.matchups.slice(0, shown)),
    best: group.best && matchupRows([group.best])[0],
    worst: group.worst && matchupRows([group.worst])[0],
    hidden: Math.max(0, group.matchups.length - shown)
  };
}

function lengthsLabel(winSeconds: number | undefined, lossSeconds: number | undefined): string {
  const clock = (seconds: number) => formatClock(Math.round(seconds));
  if (winSeconds === undefined) {
    return lossSeconds === undefined ? '' : `Losses last ${clock(lossSeconds)} on average`;
  }
  return lossSeconds === undefined
    ? `Wins last ${clock(winSeconds)} on average`
    : `Wins last ${clock(winSeconds)} on average, losses ${clock(lossSeconds)}`;
}

export function matchupRows(matchups: readonly CompMatchup[]): WinRateRow[] {
  return matchups.map(matchup => ({
    ...compRows([matchup])[0],
    details: [
      matchup.averageWinSeconds !== undefined ? `Wins ${formatClock(Math.round(matchup.averageWinSeconds))}` : undefined,
      matchup.averageLossSeconds !== undefined
        ? `${matchup.averageWinSeconds !== undefined ? 'losses' : 'Losses'} ${formatClock(Math.round(matchup.averageLossSeconds))}`
        : undefined,
      `damage ${formatCompact(matchup.averageDamage)} vs ${formatCompact(matchup.averageEnemyDamage)}`,
      `healing ${formatCompact(matchup.averageHealing)} vs ${formatCompact(matchup.averageEnemyHealing)}`
    ].filter(part => part !== undefined).join(' · ')
  }));
}

export function classRows(matchups: readonly ClassMatchup[]): WinRateRow[] {
  return matchups.map(({ classId, games, wins, winRate }) => {
    const label = CLASS_NAMES[classId] ?? 'Unknown class';
    return {
      key: String(classId),
      label,
      color: getClassColor(classId),
      icons: [{ src: getClassIconPath(classId), title: label }],
      games,
      wins,
      winRate
    };
  });
}

export function mapRows(maps: readonly MapStat[]): WinRateRow[] {
  return maps.map(({ mapId, map, games, wins, winRate, averageLengthSeconds }) => ({
    key: String(mapId),
    label: map,
    icons: [],
    games,
    wins,
    winRate,
    note: `${formatClock(Math.round(averageLengthSeconds))} average`
  }));
}

export function specRows(specs: readonly SpecStat[]): WinRateRow[] {
  return specs.map(({ spec, games, wins, winRate }) => ({
    key: String(spec),
    label: specById(spec)?.spec ?? 'Unknown spec',
    icons: [specIcon(spec)].flatMap(icon => icon ?? []),
    games,
    wins,
    winRate
  }));
}

export interface HighlightCard {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly map?: string;
  readonly start: number;
}

export function highlightCards(highlights: ArenaHighlights): HighlightCard[] {
  const fromGame = (key: string, label: string, game: ArenaGame | undefined, value: (game: ArenaGame) => string): HighlightCard[] =>
    game ? [{ key, label, value: value(game), map: game.map, start: game.start }] : [];
  const { peakRating, upset } = highlights;

  return [
    ...(peakRating ? [{ key: 'peak', label: 'Peak rating', value: peakRating.rating.toLocaleString('en-US'), start: peakRating.start }] : []),
    ...fromGame('gain', 'Biggest gain', highlights.biggestGain, game => signedChange(game.ratingChange)),
    ...fromGame('drop', 'Biggest drop', highlights.biggestDrop, game => signedChange(game.ratingChange)),
    ...fromGame('upset', 'Biggest upset', upset?.game, () => `+${Math.round(upset?.margin ?? 0)} MMR`),
    ...fromGame('longest', 'Longest game', highlights.longest, game => formatClock(game.lengthSeconds)),
    ...fromGame('quickest', 'Quickest win', highlights.quickestWin, game => formatClock(game.lengthSeconds)),
    ...fromGame('damage', 'Most damage', highlights.mostDamage, game => formatCompact(game.damage)),
    ...fromGame('healing', 'Most healing', highlights.mostHealing, game => formatCompact(game.healing))
  ];
}

export function historyPage<T>(games: readonly T[], page: number): { page: number; pages: number; games: T[] } {
  const pages = pageCount(games.length, ARENA_HISTORY_PAGE_SIZE);
  const current = Math.min(Math.max(1, page), pages);
  return { page: current, pages, games: pageSlice([...games].reverse(), current, ARENA_HISTORY_PAGE_SIZE) };
}
