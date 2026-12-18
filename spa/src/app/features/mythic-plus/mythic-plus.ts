import { DamageRange, Role } from '../../game/wow';
import { LEGION_SPECS, LegionSpec, specFor } from '../../game/wow-specs';
import { formatClock } from '../../shared/time-format';
import { foldName } from '../../shared/search-suggestions';
import { scoreColor, scoreTiers } from '../../shared/score-quality';

export interface MythicPlusSeason {
  id: string;
  name: string;
  raid: string;
  startDate: string;
}

export interface MythicPlusDungeon {
  id: string;
  challengeId: number;
  shortName: string;
  name: string;
  timerSeconds: number;
  icon: string;
  runCount: number;
  bestScore: number;
  invalidRunCount?: number;
}

export interface MythicPlusAffix {
  id: number;
  name: string;
  level: number;
  icon: string;
  description: string;
}

export interface MythicPlusMember {
  name: string;
  realm: string;
  guild?: string;
  class: number;
  race: number;
  gender: number;
  spec: string;
  role: Role;
  range?: DamageRange;
}

export interface MythicPlusGuild {
  name: string;
  realm: string;
}

export interface MythicPlusRun {
  id: string;
  dungeon: string;
  keyLevel: number;
  clearTimeSeconds: number;
  score: number;
  completedAt: string;
  affixes: number[];
  week: WeekType;
  roster: MythicPlusMember[];
  guild?: MythicPlusGuild;
  invalid?: string;
}

export const MYTHIC_PLUS_DATA_DIR = 'mythic-plus-data';

export interface MythicPlusSpecEntry {
  class: number;
  name: string;
  role: Role;
}

export type MythicPlusPlayerEntry = [name: string, realm: string, guild: string, classId: number, race: number, gender: number];

export type MythicPlusGuildEntry = [name: string, realm: string];

export type MythicPlusScoreEntry =
  | []
  | [score: number, timeMs: number]
  | [score: number, timeMs: number, scoreChange: number, timeChangeMs: number];

export type MythicPlusDepartedEntry = [player: number, score: number, timeMs: number];

type MythicPlusRunFields = [
  keyLevel: number,
  clearTimeMs: number,
  completedAtUnix: number,
  score: number,
  affixIds: number[],
  roster: Array<[player: number, spec: number]>
];

export type MythicPlusRunEntry =
  | [...MythicPlusRunFields, invalidReason?: string]
  | [...MythicPlusRunFields, guild: number | null, invalidReason?: string];

export interface MythicPlusIndex {
  version: number;
  generatedAt?: string;
  previousGeneratedAt?: string;
  tables?: string;
  season: MythicPlusSeason;
  dungeons: MythicPlusDungeon[];
  affixes: MythicPlusAffix[];
  specs: MythicPlusSpecEntry[];
  players: MythicPlusPlayerEntry[];
  guilds?: MythicPlusGuildEntry[];
  scores?: MythicPlusScoreEntry[];
  departed?: MythicPlusDepartedEntry[];
}

export function hasScanChanges(
  index: MythicPlusIndex | undefined
): index is MythicPlusIndex & { previousGeneratedAt: string; scores: MythicPlusScoreEntry[] } {
  return !!index?.previousGeneratedAt && index.scores?.length === index.players.length;
}

export function currentPlayers(index: Pick<MythicPlusIndex, 'players' | 'scores'> | undefined): MythicPlusPlayerEntry[] {
  const scores = index?.scores;
  if (!scores) {
    return index?.players ?? [];
  }

  return index.players.filter((_, position) => scores[position]?.length > 0);
}

export interface StandingChange {
  score: number;
  rank: number;
  previousRank: number;
}

const standingChangeCache = new WeakMap<MythicPlusIndex, ReadonlyMap<string, StandingChange>>();

export function standingChanges(index: MythicPlusIndex | undefined): ReadonlyMap<string, StandingChange> {
  if (!hasScanChanges(index)) {
    return new Map();
  }

  let changes = standingChangeCache.get(index);
  if (!changes) {
    changes = compareStandings(index);
    standingChangeCache.set(index, changes);
  }
  return changes;
}

interface PlacedPlayer {
  position: number;
  score: number;
  totalTime: number;
}

function compareStandings(index: MythicPlusIndex & { scores: MythicPlusScoreEntry[] }): Map<string, StandingChange> {
  const now: PlacedPlayer[] = [];
  const before: PlacedPlayer[] = [];
  index.scores.forEach((entry, position) => {
    if (entry.length === 0) {
      return;
    }
    now.push({ position, score: entry[0], totalTime: entry[1] });
    if (entry.length === 4) {
      before.push({ position, score: roundScore(entry[0] - entry[2]), totalTime: entry[1] - entry[3] });
    }
  });
  for (const [position, score, totalTime] of index.departed ?? []) {
    before.push({ position, score, totalTime });
  }

  const ranks = placesByPosition(now);
  const changes = new Map<string, StandingChange>();
  for (const [position, previousRank] of placesByPosition(before)) {
    const entry = index.scores[position];
    const rank = ranks.get(position);
    const player = index.players[position];
    if (entry?.length === 4 && rank !== undefined && player) {
      changes.set(characterKey({ name: player[0], realm: player[1] }), { score: entry[2], rank: previousRank - rank, previousRank });
    }
  }
  return changes;
}

function placesByPosition(players: readonly PlacedPlayer[]): Map<number, number> {
  const ranking = [...players].sort(comparePlaces);
  const ranks = playerRanks(ranking);
  return new Map(ranking.map((player, index) => [player.position, ranks[index]]));
}

export function exportedAt(index: Pick<MythicPlusIndex, 'generatedAt'> | undefined): Date | undefined {
  if (!index?.generatedAt) {
    return undefined;
  }
  const date = new Date(index.generatedAt);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export interface MythicPlusDungeonFile {
  version: number;
  dungeon: string;
  tables?: string;
  runs: MythicPlusRunEntry[];
}

export function sharesTables(
  index: Pick<MythicPlusIndex, 'tables' | 'players' | 'specs' | 'guilds'>,
  file: Pick<MythicPlusDungeonFile, 'tables' | 'runs'>
): boolean {
  const players = index.players.length;
  const specs = index.specs.length;
  const guilds = index.guilds?.length ?? 0;
  return index.tables === file.tables
    && file.runs.every(run => {
      const { guild } = creditAndReason(run);
      return (guild === undefined || guild < guilds) && run[5].every(([player, spec]) => player < players && spec < specs);
    });
}

function creditAndReason(entry: MythicPlusRunEntry): { guild?: number; invalidReason?: string } {
  const extras: readonly unknown[] = entry;
  const [credit, reason] = [extras[6], extras[7]];
  if (typeof credit === 'string') {
    return { invalidReason: credit };
  }
  return {
    guild: typeof credit === 'number' ? credit : undefined,
    invalidReason: typeof reason === 'string' ? reason : undefined
  };
}

export const NEWER_DATA_MESSAGE = 'The Mythic+ leaderboard is being updated. Try again in a minute.';

export function createRunDecoder(
  index: Pick<MythicPlusIndex, 'players' | 'specs' | 'guilds'>
): (file: MythicPlusDungeonFile) => MythicPlusRun[] {
  const members = new Map<number, MythicPlusMember>();
  const specCount = Math.max(1, index.specs.length);
  const guilds = (index.guilds ?? []).map(([name, realm]): MythicPlusGuild => ({ name, realm }));

  const member = (playerIndex: number, specIndex: number): MythicPlusMember | undefined => {
    const key = playerIndex * specCount + specIndex;
    let decoded = members.get(key);
    if (!decoded) {
      const player = index.players[playerIndex];
      const spec = index.specs[specIndex];
      if (!player || !spec) {
        return undefined;
      }

      const [name, realm, guild, classId, race, gender] = player;
      decoded = {
        name, realm, guild: guild || undefined, class: classId, race, gender,
        spec: spec.name, role: spec.role, range: specFor(spec.class, spec.name)?.range
      };
      members.set(key, decoded);
    }

    return decoded;
  };

  return file => {
    const weeks = entryWeeks(file.runs);
    return file.runs.map((entry, position) => {
      const [keyLevel, clearTimeMs, completedAt, score, affixes, roster] = entry;
      const { guild, invalidReason } = creditAndReason(entry);
      const credited = guild === undefined ? undefined : guilds[guild];
      return {
        id: `${file.dungeon}-${position + 1}`,
        dungeon: file.dungeon,
        keyLevel,
        clearTimeSeconds: clearTimeMs / 1000,
        score,
        completedAt: new Date(completedAt * 1000).toISOString(),
        affixes,
        week: weeks[position],
        roster: roster
          .map(([playerIndex, specIndex]) => member(playerIndex, specIndex))
          .filter((decoded): decoded is MythicPlusMember => decoded !== undefined),
        ...(credited === undefined ? {} : { guild: credited }),
        ...(invalidReason === undefined ? {} : { invalid: invalidReason })
      };
    });
  };
}

function entryWeeks(entries: readonly MythicPlusRunEntry[]): WeekType[] {
  const timed = entries.map(([, , completedAt, , affixes]) => ({ affixes, at: completedAt * 1000 }));
  const weeks = spanWeeks(timed);
  return timed.map(({ affixes, at }) => weekTypeAt(affixes, at, weeks) ?? 'fortified');
}

export interface SplitRuns {
  readonly runs: MythicPlusRun[];
  readonly invalidRuns: MythicPlusRun[];
}

export function splitInvalidRuns(runs: readonly MythicPlusRun[]): SplitRuns {
  const split: SplitRuns = { runs: [], invalidRuns: [] };
  for (const run of runs) {
    (run.invalid === undefined ? split.runs : split.invalidRuns).push(run);
  }
  return split;
}

export function latestFirst(a: Pick<MythicPlusRun, 'completedAt'>, b: Pick<MythicPlusRun, 'completedAt'>): number {
  return a.completedAt < b.completedAt ? 1 : a.completedAt > b.completedAt ? -1 : 0;
}

export function invalidRunCount(index: Pick<MythicPlusIndex, 'dungeons'> | undefined): number {
  return (index?.dungeons ?? []).reduce((total, dungeon) => total + (dungeon.invalidRunCount ?? 0), 0);
}

export interface UpgradeCutoff {
  upgrades: number;
  percent: number;
}

export const UPGRADE_CUTOFFS: ReadonlyArray<UpgradeCutoff> = [
  { upgrades: 3, percent: 60 },
  { upgrades: 2, percent: 80 },
  { upgrades: 1, percent: 100 }
];

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  tank: 'Tank',
  healer: 'Healer',
  dps: 'DPS'
};

const ROLE_ORDER: Readonly<Record<Role, number>> = { tank: 0, healer: 1, dps: 2 };

export function keystoneUpgrades(clearTimeSeconds: number, timerSeconds: number): number {
  if (!(clearTimeSeconds > 0) || !(timerSeconds > 0)) {
    return 0;
  }

  return UPGRADE_CUTOFFS.find(cutoff => clearTimeSeconds * 100 <= timerSeconds * cutoff.percent)?.upgrades ?? 0;
}

export function upgradeCutoffs(timerSeconds: number): Array<UpgradeCutoff & { seconds: number }> {
  return UPGRADE_CUTOFFS.map(cutoff => ({
    ...cutoff,
    seconds: Math.floor((timerSeconds * cutoff.percent) / 100)
  }));
}

export function formatTimerDelta(clearTimeSeconds: number, timerSeconds: number): string {
  const delta = Math.round(clearTimeSeconds - timerSeconds);
  if (!Number.isFinite(delta) || delta === 0) {
    return '0:00';
  }

  return `${delta < 0 ? '-' : '+'}${formatClock(Math.abs(delta))}`;
}

export interface AffixWeek {
  affixes: number[];
  since: number;
}

export function currentAffixWeek(runs: readonly Pick<MythicPlusRun, 'affixes' | 'completedAt'>[]): AffixWeek | undefined {
  let newest: { affixes: number[]; at: number } | undefined;
  for (const run of runs) {
    const at = Date.parse(run.completedAt);
    if (run.affixes.length === 3 && (!newest || at > newest.at)) {
      newest = { affixes: run.affixes, at };
    }
  }

  if (!newest) {
    return undefined;
  }

  const week = newest.affixes;
  let lastOtherWeek = 0;
  for (const run of runs) {
    const at = Date.parse(run.completedAt);
    if (at > lastOtherWeek && run.affixes.some((id, slot) => id !== week[slot])) {
      lastOtherWeek = at;
    }
  }

  return { affixes: [...week], since: lastOtherWeek + 1 };
}

export type WeekType = 'fortified' | 'tyrannical';

export const WEEK_TYPES: readonly WeekType[] = ['fortified', 'tyrannical'];

export const WEEK_LABELS: Readonly<Record<WeekType, string>> = { fortified: 'Fortified', tyrannical: 'Tyrannical' };

export const WEEK_AFFIX_IDS: Readonly<Record<WeekType, number>> = { fortified: 10, tyrannical: 9 };

function weekTypeOf(affixes: readonly number[]): WeekType | undefined {
  return WEEK_TYPES.find(week => affixes.includes(WEEK_AFFIX_IDS[week]));
}

function weekTypeAt(affixes: readonly number[], at: number, weeks: readonly AffixWeekSpan[]): WeekType | undefined {
  return weekTypeOf(affixes) ?? weekTypeOf(weeks[weekIndexAt(weeks, at)]?.affixes ?? []);
}

export interface AffixWeekSpan extends AffixWeek {
  until?: number;
}

interface TimedAffixes {
  affixes: readonly number[];
  at: number;
}

const sameAffixes = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((id, slot) => id === b[slot]);

export function affixWeeks(runs: readonly Pick<MythicPlusRun, 'affixes' | 'completedAt'>[]): AffixWeekSpan[] {
  return spanWeeks(runs.map(run => ({ affixes: run.affixes, at: Date.parse(run.completedAt) })));
}

function spanWeeks(timed: readonly TimedAffixes[]): AffixWeekSpan[] {
  const full = timed.filter(run => run.affixes.length === 3).sort((a, b) => a.at - b.at);

  const segments: Array<{ affixes: number[]; first: number }> = [];
  for (const run of full) {
    const last = segments[segments.length - 1];
    if (!last || !sameAffixes(last.affixes, run.affixes)) {
      segments.push({ affixes: [...run.affixes], first: run.at });
    }
  }

  const weeks: AffixWeekSpan[] = segments.map((segment, index) => {
    if (index === 0) {
      return { affixes: segment.affixes, since: 0 };
    }

    let lastOther = segments[index - 1].first;
    for (const run of timed) {
      if (run.at < segment.first && run.at > lastOther
        && run.affixes.some((id, slot) => id !== segment.affixes[slot])) {
        lastOther = run.at;
      }
    }
    return { affixes: segment.affixes, since: lastOther + 1 };
  });

  weeks.forEach((week, index) => {
    if (index + 1 < weeks.length) {
      week.until = weeks[index + 1].since;
    }
  });
  return weeks;
}

export function weekIndexAt(weeks: readonly AffixWeekSpan[], at: number): number {
  for (let index = weeks.length - 1; index >= 0; index--) {
    if (at >= weeks[index].since) {
      return index;
    }
  }
  return -1;
}

export function upgradeStars(upgrades: number): string {
  return '★'.repeat(Math.max(0, Math.min(3, upgrades)));
}

type RunOrderFields = Pick<MythicPlusRun, 'id' | 'score' | 'clearTimeSeconds'>;

export function compareRuns(a: RunOrderFields, b: RunOrderFields): number {
  return b.score - a.score
    || a.clearTimeSeconds - b.clearTimeSeconds
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function rankRuns<T extends RunOrderFields>(runs: readonly T[]): T[] {
  return [...runs].sort(compareRuns);
}

export interface ScoreColors {
  tiers: number[] | undefined;
  dungeons: number;
}

export function seasonScoreColors(index: MythicPlusIndex | undefined): ScoreColors {
  return {
    tiers: scoreTiers((index?.scores ?? []).flatMap(entry => entry.length === 0 ? [] : [entry[0]])),
    dungeons: index?.dungeons.length ?? 0
  };
}

export function runScoreColor(score: number, colors: ScoreColors): string {
  return scoreColor(score * Math.max(1, colors.dungeons), colors.tiers);
}

export function runIncludesPlayer(run: { roster: ReadonlyArray<Pick<MythicPlusMember, 'name'>> }, query: string): boolean {
  const needle = foldName(query.trim());
  return !needle || run.roster.some(member => foldedMemberName(member).includes(needle));
}

export function characterKey(member: Pick<MythicPlusMember, 'name' | 'realm'>): string {
  return `${member.name}|${member.realm}`;
}

export function runIncludesCharacter(
  run: { roster: ReadonlyArray<Pick<MythicPlusMember, 'name' | 'realm'>> },
  key: string
): boolean {
  return run.roster.some(member => characterKey(member) === key);
}

export function memberNameMatches(member: Pick<MythicPlusMember, 'name'>, query: string): boolean {
  const needle = foldName(query.trim());
  return !needle || foldedMemberName(member).includes(needle);
}

export type WeekBests<T = MythicPlusRun> = Partial<Record<WeekType, T>>;

function pointTenths(score: number): number {
  return Math.ceil(Math.round(score * 10) / 2);
}

export function keyPoints(score: number): number {
  return pointTenths(score) / 10;
}

export function splitScore(dungeons: Iterable<Readonly<WeekBests<Pick<MythicPlusRun, 'score'>>>>): number {
  let tenths = 0;
  for (const { fortified, tyrannical } of dungeons) {
    tenths += (fortified ? pointTenths(fortified.score) : 0) + (tyrannical ? pointTenths(tyrannical.score) : 0);
  }
  return tenths / 10;
}

export function bestOfWeeks<T extends Pick<MythicPlusRun, 'score' | 'clearTimeSeconds'>>(
  { fortified, tyrannical }: Readonly<WeekBests<T>>
): T | undefined {
  return fortified && tyrannical && isBetterRun(tyrannical, fortified) ? tyrannical : fortified ?? tyrannical;
}

export interface PlayerScore {
  key: string;
  member: MythicPlusMember;
  primarySpec: string;
  score: number;
  totalTime: number;
  weekBests: ReadonlyMap<string, Readonly<WeekBests>>;
}

interface PlayerTally {
  member: MythicPlusMember;
  topRun: MythicPlusRun;
  weekBests: Map<string, WeekBests>;
  specRuns: Map<string, number>;
}

const memberKeys = new WeakMap<MythicPlusMember, string>();

function memberKey(member: MythicPlusMember): string {
  let key = memberKeys.get(member);
  if (key === undefined) {
    key = characterKey(member);
    memberKeys.set(member, key);
  }
  return key;
}

const memberSpecs = new WeakMap<MythicPlusMember, LegionSpec | null>();

function memberSpec(member: MythicPlusMember): LegionSpec | undefined {
  let spec = memberSpecs.get(member);
  if (spec === undefined) {
    spec = specFor(member.class, member.spec) ?? null;
    memberSpecs.set(member, spec);
  }
  return spec ?? undefined;
}

function tallyRun(players: Map<string, PlayerTally>, run: MythicPlusRun, member: MythicPlusMember): void {
  const key = memberKey(member);
  let player = players.get(key);
  if (!player) {
    player = { member, topRun: run, weekBests: new Map(), specRuns: new Map() };
    players.set(key, player);
  } else if (isBetterRun(run, player.topRun)) {
    player.member = member;
    player.topRun = run;
  }
  player.specRuns.set(member.spec, (player.specRuns.get(member.spec) ?? 0) + 1);
  addWeekBest(player.weekBests, run);
}

export function addWeekBest(weekBests: Map<string, WeekBests>, run: MythicPlusRun): void {
  const bests = weekBests.get(run.dungeon);
  if (!bests) {
    weekBests.set(run.dungeon, run.week === 'fortified'
      ? { fortified: run, tyrannical: undefined }
      : { fortified: undefined, tyrannical: run });
  } else {
    const best = bests[run.week];
    if (!best || isBetterRun(run, best)) {
      bests[run.week] = run;
    }
  }
}

export function weekBestTotals(weekBests: ReadonlyMap<string, Readonly<WeekBests>>): Pick<PlayerScore, 'score' | 'totalTime'> {
  let tenths = 0;
  let time = 0;
  for (const { fortified, tyrannical } of weekBests.values()) {
    if (fortified) {
      tenths += pointTenths(fortified.score);
      time += fortified.clearTimeSeconds;
    }
    if (tyrannical) {
      tenths += pointTenths(tyrannical.score);
      time += tyrannical.clearTimeSeconds;
    }
  }
  return { score: tenths / 10, totalTime: Math.round(time * 1000) / 1000 };
}

export function rankPlayers(
  runs: readonly MythicPlusRun[],
  include?: (member: MythicPlusMember) => boolean
): PlayerScore[] {
  const players = new Map<string, PlayerTally>();

  for (const run of runs) {
    for (const member of run.roster) {
      if (!include || include(member)) {
        tallyRun(players, run, member);
      }
    }
  }

  return rankTallies(players);
}

export function rankPlayersBySpec(runs: readonly MythicPlusRun[]): Map<LegionSpec, PlayerScore[]> {
  const bySpec = new Map<LegionSpec, Map<string, PlayerTally>>();

  for (const run of runs) {
    for (const member of run.roster) {
      const spec = memberSpec(member);
      if (!spec) {
        continue;
      }

      let players = bySpec.get(spec);
      if (!players) {
        players = new Map();
        bySpec.set(spec, players);
      }
      tallyRun(players, run, member);
    }
  }

  return new Map([...bySpec].map(([spec, players]) => [spec, rankTallies(players)]));
}

export interface SpecChampions {
  spec: LegionSpec;
  champions: PlayerScore[];
}

export function specChampions(runs: readonly MythicPlusRun[]): SpecChampions[] {
  return [...rankPlayersBySpec(runs)]
    .map(([spec, ranked]) => ({ spec, champions: ranked.filter(player => samePlace(player, ranked[0])) }))
    .sort((a, b) => LEGION_SPECS.indexOf(a.spec) - LEGION_SPECS.indexOf(b.spec));
}

function rankTallies(players: ReadonlyMap<string, PlayerTally>): PlayerScore[] {
  return [...players].map(([key, player]) => {
    let primarySpec = player.member.spec;
    let primarySpecRuns = player.specRuns.get(primarySpec) ?? 0;
    for (const [spec, count] of player.specRuns) {
      if (count > primarySpecRuns) {
        primarySpec = spec;
        primarySpecRuns = count;
      }
    }

    return { key, member: player.member, primarySpec, ...weekBestTotals(player.weekBests), weekBests: player.weekBests };
  }).sort((a, b) => comparePlaces(a, b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

function roundScore(score: number): number {
  return Math.round(score * 10) / 10;
}

export function comparePlaces(a: Pick<PlayerScore, 'score' | 'totalTime'>, b: Pick<PlayerScore, 'score' | 'totalTime'>): number {
  return b.score - a.score || a.totalTime - b.totalTime;
}

export function samePlace(a: Pick<PlayerScore, 'score' | 'totalTime'>, b: Pick<PlayerScore, 'score' | 'totalTime'>): boolean {
  return a.score === b.score && a.totalTime === b.totalTime;
}

export interface ScopeRank {
  rank: number;
  total: number;
  position?: number;
}

export function scopeRank(
  ranking: readonly PlayerScore[],
  key: string,
  inScope: (player: PlayerScore) => boolean = () => true
): ScopeRank | undefined {
  let total = 0;
  let place = 0;
  let previous: PlayerScore | undefined;
  let found: { rank: number; position: number } | undefined;
  for (const player of ranking) {
    if (!inScope(player)) {
      continue;
    }

    total++;
    if (!previous || !samePlace(player, previous)) {
      place = total;
    }
    previous = player;
    if (player.key === key) {
      found = { rank: place, position: total };
    }
  }

  return found === undefined ? undefined : { ...found, total };
}

export function playerRanks(ranking: readonly Pick<PlayerScore, 'score' | 'totalTime'>[]): number[] {
  const ranks: number[] = [];
  ranking.forEach((player, index) => {
    ranks.push(index > 0 && samePlace(player, ranking[index - 1]) ? ranks[index - 1] : index + 1);
  });
  return ranks;
}

export function isBetterRun(
  candidate: Pick<MythicPlusRun, 'score' | 'clearTimeSeconds'>,
  current: Pick<MythicPlusRun, 'score' | 'clearTimeSeconds'>
): boolean {
  return candidate.score > current.score
    || (candidate.score === current.score && candidate.clearTimeSeconds < current.clearTimeSeconds);
}

export function sortRoster<T extends Pick<MythicPlusMember, 'role'>>(roster: readonly T[]): T[] {
  return [...roster].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}

const foldedNames = new WeakMap<object, string>();

export function foldedMemberName(member: Pick<MythicPlusMember, 'name'>): string {
  let folded = foldedNames.get(member);
  if (folded === undefined) {
    folded = foldName(member.name);
    foldedNames.set(member, folded);
  }

  return folded;
}
