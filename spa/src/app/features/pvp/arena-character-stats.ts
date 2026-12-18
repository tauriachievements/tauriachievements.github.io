import { ArenaGame, ArenaPerson, ArenaSlot } from './arena-character';

export interface ArenaRecord {
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number;
  readonly ratingChange: number;
  readonly averageLengthSeconds: number;
}

export interface RatingPoint {
  readonly start: number;
  readonly rating: number;
  readonly change: number;
  readonly won: boolean;
}

export interface ArenaStreaks {
  readonly longestWin: number;
  readonly longestLoss: number;
  readonly current: { readonly won: boolean; readonly length: number } | undefined;
}

export interface PersonStat {
  readonly person: ArenaPerson;
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly winRate: number;
  readonly ratingChange: number;
  readonly lastPlayed: number;
  readonly spec: number;
}

export interface TeamStat {
  readonly people: readonly ArenaPerson[];
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly ratingChange: number;
}

export interface CompStat {
  readonly specs: readonly number[];
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
}

export interface CompMatchup {
  readonly specs: readonly number[];
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly averageWinSeconds: number | undefined;
  readonly averageLossSeconds: number | undefined;
  readonly averageDamage: number;
  readonly averageEnemyDamage: number;
  readonly averageHealing: number;
  readonly averageEnemyHealing: number;
}

export interface KillingBlowShare {
  readonly spec: number;
  readonly share: number;
}

export interface CompMatchupGroup {
  readonly specs: readonly number[];
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly averageWinSeconds: number | undefined;
  readonly averageLossSeconds: number | undefined;
  readonly killingBlows: readonly KillingBlowShare[];
  readonly matchups: readonly CompMatchup[];
  readonly best: CompMatchup | undefined;
  readonly worst: CompMatchup | undefined;
}

export interface ClassMatchup {
  readonly classId: number;
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
}

export interface MapStat {
  readonly mapId: number;
  readonly map: string;
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly averageLengthSeconds: number;
}

export interface ActivityGrid {
  readonly cells: readonly (readonly number[])[];
  readonly max: number;
  readonly busiestDay: number | undefined;
  readonly busiestHour: number | undefined;
}

export interface ArenaPerformance {
  readonly averageDamage: number;
  readonly averageHealing: number;
  readonly averageDamageTaken: number;
  readonly killingBlows: number;
  readonly killingBlowsPerGame: number;
  readonly deathsPerGame: number;
  readonly deathlessShare: number;
}

export interface SpecStat {
  readonly spec: number;
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
}

export interface ArenaHighlights {
  readonly biggestGain?: ArenaGame;
  readonly biggestDrop?: ArenaGame;
  readonly upset?: { readonly game: ArenaGame; readonly margin: number };
  readonly longest?: ArenaGame;
  readonly quickestWin?: ArenaGame;
  readonly mostDamage?: ArenaGame;
  readonly mostHealing?: ArenaGame;
  readonly peakRating?: { readonly rating: number; readonly start: number };
}

export const QUICKEST_WIN_MIN_SECONDS = 60;

const MONDAY_FIRST: Readonly<Record<string, number>> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

export function arenaRecord(games: readonly ArenaGame[]): ArenaRecord {
  const wins = games.filter(game => game.won).length;
  return {
    games: games.length,
    wins,
    losses: games.length - wins,
    winRate: share(wins, games.length),
    ratingChange: sum(games, game => game.ratingChange),
    averageLengthSeconds: average(games, game => game.lengthSeconds)
  };
}

export function ratingHistory(games: readonly ArenaGame[]): RatingPoint[] {
  return games.map(game => ({ start: game.start, rating: game.rating + game.ratingChange, change: game.ratingChange, won: game.won }));
}

export function arenaStreaks(games: readonly ArenaGame[]): ArenaStreaks {
  let longestWin = 0;
  let longestLoss = 0;
  let current: { won: boolean; length: number } | undefined;

  for (const game of games) {
    current = current?.won === game.won ? { won: game.won, length: current.length + 1 } : { won: game.won, length: 1 };
    if (current.won) {
      longestWin = Math.max(longestWin, current.length);
    } else {
      longestLoss = Math.max(longestLoss, current.length);
    }
  }

  return { longestWin, longestLoss, current };
}

export function partnerStats(games: readonly ArenaGame[]): PersonStat[] {
  return personStats(games, game => game.teammates).sort((left, right) =>
    right.games - left.games || right.wins - left.wins || byName(left.person, right.person)
  );
}

export function opponentStats(games: readonly ArenaGame[]): PersonStat[] {
  return personStats(games, game => game.opponents).sort((left, right) =>
    right.games - left.games || right.losses - left.losses || byName(left.person, right.person)
  );
}

export function nemesis(opponents: readonly PersonStat[], minGames = 3): PersonStat | undefined {
  return pickBest(
    opponents.filter(stat => stat.games >= minGames && stat.losses > 0),
    (left, right) => right.losses - left.losses || left.winRate - right.winRate || right.games - left.games
  );
}

export function favouriteTarget(opponents: readonly PersonStat[], minGames = 3): PersonStat | undefined {
  return pickBest(
    opponents.filter(stat => stat.games >= minGames && stat.wins > 0),
    (left, right) => right.wins - left.wins || right.winRate - left.winRate || right.games - left.games
  );
}

export function teamStats(games: readonly ArenaGame[]): TeamStat[] {
  const teams = new Map<string, { people: ArenaPerson[]; games: number; wins: number; ratingChange: number }>();

  for (const game of games) {
    const people = game.teammates.map(slot => slot.person);
    if (people.length < 2 || people.some(person => !person.name)) {
      continue;
    }
    const sorted = [...people].sort(byName);
    const key = sorted.map(personKey).join('+');
    const team = teams.get(key) ?? { people: sorted, games: 0, wins: 0, ratingChange: 0 };
    team.games++;
    team.wins += game.won ? 1 : 0;
    team.ratingChange += game.ratingChange;
    teams.set(key, team);
  }

  return [...teams.values()]
    .map(team => ({ ...team, winRate: share(team.wins, team.games) }))
    .sort((left, right) => right.games - left.games || right.wins - left.wins || byName(left.people[0], right.people[0]));
}

export function ownComps(games: readonly ArenaGame[]): CompStat[] {
  return compStats(games, game => [game.spec, ...game.teammates.map(slot => slot.spec)]);
}

export function enemyComps(games: readonly ArenaGame[]): CompStat[] {
  return compStats(games, game => game.opponents.map(slot => slot.spec));
}

export const MATCHUP_MIN_GAMES = 3;

export function compMatchups(games: readonly ArenaGame[]): CompMatchupGroup[] {
  interface Played { specs: number[]; games: ArenaGame[] }
  const groups = new Map<string, Played & { byEnemy: Map<string, Played> }>();
  for (const game of games) {
    const own = knownComp([game.spec, ...game.teammates.map(slot => slot.spec)]);
    const enemy = knownComp(game.opponents.map(slot => slot.spec));
    if (!own || !enemy) {
      continue;
    }
    const group = groups.get(own.join('+')) ?? { specs: own, games: [], byEnemy: new Map<string, Played>() };
    group.games.push(game);
    const matchup: Played = group.byEnemy.get(enemy.join('+')) ?? { specs: enemy, games: [] };
    matchup.games.push(game);
    group.byEnemy.set(enemy.join('+'), matchup);
    groups.set(own.join('+'), group);
  }

  return [...groups.values()]
    .map(group => {
      const matchups = [...group.byEnemy.values()].map(({ specs, games: played }) => compMatchup(specs, played)).sort(byGames);
      const settled = matchups.filter(matchup => matchup.games >= MATCHUP_MIN_GAMES);
      return {
        specs: group.specs,
        ...gameLengths(group.games),
        killingBlows: killingBlowShares(group.games),
        matchups,
        best: pickBest(settled.filter(matchup => matchup.winRate >= 0.5), (left, right) => right.winRate - left.winRate || right.games - left.games),
        worst: pickBest(settled.filter(matchup => matchup.winRate < 0.5), (left, right) => left.winRate - right.winRate || right.games - left.games)
      };
    })
    .sort(byGames);
}

export function classMatchups(games: readonly ArenaGame[]): ClassMatchup[] {
  const tally = new Map<number, { games: number; wins: number }>();
  for (const game of games) {
    for (const classId of new Set(game.opponents.map(slot => slot.person.classId).filter(classId => classId > 0))) {
      const entry = tally.get(classId) ?? { games: 0, wins: 0 };
      entry.games++;
      entry.wins += game.won ? 1 : 0;
      tally.set(classId, entry);
    }
  }

  return [...tally]
    .map(([classId, entry]) => ({ classId, ...entry, winRate: share(entry.wins, entry.games) }))
    .sort((left, right) => right.games - left.games || left.classId - right.classId);
}

export function mapStats(games: readonly ArenaGame[]): MapStat[] {
  const maps = new Map<number, ArenaGame[]>();
  for (const game of games) {
    maps.set(game.mapId, [...(maps.get(game.mapId) ?? []), game]);
  }

  return [...maps]
    .map(([mapId, played]) => {
      const record = arenaRecord(played);
      return {
        mapId,
        map: played[0].map,
        games: record.games,
        wins: record.wins,
        winRate: record.winRate,
        averageLengthSeconds: record.averageLengthSeconds
      };
    })
    .sort((left, right) => right.games - left.games || left.map.localeCompare(right.map));
}

export function activityGrid(games: readonly ArenaGame[], timeZone?: string): ActivityGrid {
  const cells = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  const format = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', hourCycle: 'h23' });

  for (const game of games) {
    const parts = format.formatToParts(new Date(game.start * 1000));
    const day = MONDAY_FIRST[parts.find(part => part.type === 'weekday')?.value ?? ''];
    const hour = Number(parts.find(part => part.type === 'hour')?.value) % 24;
    if (day !== undefined && Number.isInteger(hour)) {
      cells[day][hour]++;
    }
  }

  const dayTotals = cells.map(row => row.reduce((total, count) => total + count, 0));
  const hourTotals = cells[0].map((_, hour) => cells.reduce((total, row) => total + row[hour], 0));
  return {
    cells,
    max: Math.max(0, ...cells.flat()),
    busiestDay: indexOfMax(dayTotals),
    busiestHour: indexOfMax(hourTotals)
  };
}

export function arenaPerformance(games: readonly ArenaGame[]): ArenaPerformance {
  const killingBlows = sum(games, game => game.killingBlows);
  return {
    averageDamage: average(games, game => game.damage),
    averageHealing: average(games, game => game.healing),
    averageDamageTaken: average(games, game => game.damageTaken),
    killingBlows,
    killingBlowsPerGame: share(killingBlows, games.length),
    deathsPerGame: average(games, game => game.deaths),
    deathlessShare: share(games.filter(game => game.deaths === 0).length, games.length)
  };
}

export function specStats(games: readonly ArenaGame[]): SpecStat[] {
  const specs = new Map<number, { games: number; wins: number }>();
  for (const game of games.filter(played => played.spec > 0)) {
    const entry = specs.get(game.spec) ?? { games: 0, wins: 0 };
    entry.games++;
    entry.wins += game.won ? 1 : 0;
    specs.set(game.spec, entry);
  }

  return [...specs]
    .map(([spec, entry]) => ({ spec, ...entry, winRate: share(entry.wins, entry.games) }))
    .sort((left, right) => right.games - left.games || left.spec - right.spec);
}

export function arenaHighlights(games: readonly ArenaGame[]): ArenaHighlights {
  const wins = games.filter(game => game.won);
  const upsets = wins.flatMap(game => {
    const margin = upsetMargin(game);
    return margin !== undefined && margin > 0 ? [{ game, margin }] : [];
  });
  const peak = pickBest(ratingHistory(games), (left, right) => right.rating - left.rating);

  return {
    biggestGain: pickBest(games.filter(game => game.ratingChange > 0), (left, right) => right.ratingChange - left.ratingChange),
    biggestDrop: pickBest(games.filter(game => game.ratingChange < 0), (left, right) => left.ratingChange - right.ratingChange),
    upset: pickBest(upsets, (left, right) => right.margin - left.margin),
    longest: pickBest(games, (left, right) => right.lengthSeconds - left.lengthSeconds),
    quickestWin: pickBest(
      wins.filter(game => game.lengthSeconds >= QUICKEST_WIN_MIN_SECONDS),
      (left, right) => left.lengthSeconds - right.lengthSeconds
    ),
    mostDamage: pickBest(games.filter(game => game.damage > 0), (left, right) => right.damage - left.damage),
    mostHealing: pickBest(games.filter(game => game.healing > 0), (left, right) => right.healing - left.healing),
    peakRating: peak && { rating: peak.rating, start: peak.start }
  };
}

export function personKey(person: Pick<ArenaPerson, 'name' | 'realm'>): string {
  return `${person.realm}/${person.name.toLowerCase()}`;
}

function personStats(games: readonly ArenaGame[], others: (game: ArenaGame) => readonly ArenaSlot[]): PersonStat[] {
  const people = new Map<string, {
    person: ArenaPerson;
    games: number;
    wins: number;
    ratingChange: number;
    lastPlayed: number;
    specs: Map<number, number>;
  }>();

  for (const game of games) {
    for (const slot of others(game)) {
      if (!slot.person.name) {
        continue;
      }
      const key = personKey(slot.person);
      const entry = people.get(key)
        ?? { person: slot.person, games: 0, wins: 0, ratingChange: 0, lastPlayed: 0, specs: new Map<number, number>() };
      entry.games++;
      entry.wins += game.won ? 1 : 0;
      entry.ratingChange += game.ratingChange;
      entry.lastPlayed = Math.max(entry.lastPlayed, game.start);
      entry.specs.set(slot.spec, (entry.specs.get(slot.spec) ?? 0) + 1);
      people.set(key, entry);
    }
  }

  return [...people.values()].map(({ specs, ...entry }) => ({
    ...entry,
    losses: entry.games - entry.wins,
    winRate: share(entry.wins, entry.games),
    spec: mostPlayedSpec(specs)
  }));
}

function mostPlayedSpec(specs: ReadonlyMap<number, number>): number {
  const known = [...specs].filter(([spec]) => spec > 0);
  return pickBest(known, (left, right) => right[1] - left[1])?.[0] ?? 0;
}

function compStats(games: readonly ArenaGame[], specsOf: (game: ArenaGame) => number[]): CompStat[] {
  const comps = new Map<string, { specs: number[]; games: number; wins: number }>();
  for (const game of games) {
    const specs = knownComp(specsOf(game));
    if (!specs) {
      continue;
    }
    const key = specs.join('+');
    const entry = comps.get(key) ?? { specs, games: 0, wins: 0 };
    entry.games++;
    entry.wins += game.won ? 1 : 0;
    comps.set(key, entry);
  }

  return [...comps.values()]
    .map(entry => ({ ...entry, winRate: share(entry.wins, entry.games) }))
    .sort(byGames);
}

function knownComp(specs: number[]): number[] | undefined {
  return specs.length > 0 && specs.every(spec => spec > 0) ? specs.sort((left, right) => left - right) : undefined;
}

function gameLengths(games: readonly ArenaGame[]): Pick<CompMatchup, 'games' | 'wins' | 'winRate' | 'averageWinSeconds' | 'averageLossSeconds'> {
  const wins = games.filter(game => game.won);
  const losses = games.filter(game => !game.won);
  return {
    games: games.length,
    wins: wins.length,
    winRate: share(wins.length, games.length),
    averageWinSeconds: wins.length > 0 ? average(wins, game => game.lengthSeconds) : undefined,
    averageLossSeconds: losses.length > 0 ? average(losses, game => game.lengthSeconds) : undefined
  };
}

function compMatchup(specs: number[], games: readonly ArenaGame[]): CompMatchup {
  return {
    specs,
    ...gameLengths(games),
    averageDamage: average(games, game => game.damage + sum(game.teammates, slot => slot.damage)),
    averageEnemyDamage: average(games, game => sum(game.opponents, slot => slot.damage)),
    averageHealing: average(games, game => game.healing + sum(game.teammates, slot => slot.healing)),
    averageEnemyHealing: average(games, game => sum(game.opponents, slot => slot.healing))
  };
}

function killingBlowShares(games: readonly ArenaGame[]): KillingBlowShare[] {
  const bySpec = new Map<number, number>();
  for (const game of games) {
    for (const { spec, killingBlows } of [game, ...game.teammates]) {
      bySpec.set(spec, (bySpec.get(spec) ?? 0) + killingBlows);
    }
  }
  const total = sum([...bySpec.values()], blows => blows);
  return total === 0
    ? []
    : [...bySpec]
      .map(([spec, blows]) => ({ spec, share: blows / total }))
      .sort((left, right) => right.share - left.share || left.spec - right.spec);
}

function byGames(left: CompStat, right: CompStat): number {
  return right.games - left.games || right.wins - left.wins || left.specs.join('+').localeCompare(right.specs.join('+'));
}

function upsetMargin(game: ArenaGame): number | undefined {
  if (game.opponents.length === 0) {
    return undefined;
  }
  const own = [game.mmr, ...game.teammates.map(slot => slot.mmr)];
  return average(game.opponents, slot => slot.mmr) - own.reduce((total, mmr) => total + mmr, 0) / own.length;
}

function pickBest<T>(items: readonly T[], compare: (left: T, right: T) => number): T | undefined {
  return items.reduce<T | undefined>((best, item) => (best === undefined || compare(item, best) < 0 ? item : best), undefined);
}

function indexOfMax(values: readonly number[]): number | undefined {
  const max = Math.max(0, ...values);
  return max > 0 ? values.indexOf(max) : undefined;
}

function byName(left: Pick<ArenaPerson, 'name'>, right: Pick<ArenaPerson, 'name'>): number {
  return left.name.localeCompare(right.name);
}

function sum<T>(items: readonly T[], value: (item: T) => number): number {
  return items.reduce((total, item) => total + value(item), 0);
}

function average<T>(items: readonly T[], value: (item: T) => number): number {
  return share(sum(items, value), items.length);
}

function share(part: number, whole: number): number {
  return whole > 0 ? part / whole : 0;
}
