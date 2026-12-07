import {
  MythicPlusGuild,
  MythicPlusMember,
  MythicPlusPlayerEntry,
  MythicPlusRun,
  PlayerScore,
  WeekBests,
  addWeekBest,
  comparePlaces,
  isBetterRun,
  playerRanks,
  samePlace,
  weekBestTotals
} from './mythic-plus';
import { DungeonTimers, isTimed } from './mythic-plus-activity';
import { realmSlug } from '../../game/wow';

export type GuildOrder = 'score' | 'key' | 'runs';

export interface GuildScore {
  key: string;
  guild: MythicPlusGuild;
  score: number;
  totalTime: number;
  runs: number;
  timedRuns: number;
  topKey?: MythicPlusRun;
  weekBests: ReadonlyMap<string, Readonly<WeekBests>>;
}

const ORDER_VALUES: Readonly<Record<GuildOrder, (guild: GuildScore) => number>> = {
  score: () => 0,
  key: guild => guild.topKey?.keyLevel ?? 0,
  runs: guild => guild.runs
};

export function guildKey(guild: MythicPlusGuild): string {
  return `${guild.name}|${guild.realm}`;
}

export function rankGuilds(runs: readonly MythicPlusRun[], timers: DungeonTimers, order: GuildOrder = 'score'): GuildScore[] {
  const tallies = new Map<string, Omit<GuildScore, 'score' | 'totalTime' | 'weekBests'> & { weekBests: Map<string, WeekBests> }>();
  for (const run of runs) {
    if (!run.guild) {
      continue;
    }

    const key = guildKey(run.guild);
    let tally = tallies.get(key);
    if (!tally) {
      tally = { key, guild: run.guild, runs: 0, timedRuns: 0, weekBests: new Map() };
      tallies.set(key, tally);
    }
    tally.runs++;
    if (isTimed(run, timers)) {
      tally.timedRuns++;
      if (!tally.topKey || isHigherKey(run, tally.topKey)) {
        tally.topKey = run;
      }
    }
    addWeekBest(tally.weekBests, run);
  }

  const value = ORDER_VALUES[order];
  return [...tallies.values()]
    .map((tally): GuildScore => ({ ...tally, ...weekBestTotals(tally.weekBests) }))
    .sort((a, b) => value(b) - value(a) || comparePlaces(a, b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

function isHigherKey(candidate: MythicPlusRun, current: MythicPlusRun): boolean {
  return candidate.keyLevel > current.keyLevel || (candidate.keyLevel === current.keyLevel && isBetterRun(candidate, current));
}

export function guildRanks(ranking: readonly GuildScore[], order: GuildOrder): number[] {
  const value = ORDER_VALUES[order];
  const ranks: number[] = [];
  ranking.forEach((guild, index) => {
    const previous = ranking[index - 1];
    ranks.push(previous && value(guild) === value(previous) && samePlace(guild, previous) ? ranks[index - 1] : index + 1);
  });
  return ranks;
}

export function guildsWithMembers(players: readonly MythicPlusPlayerEntry[]): Set<string> {
  return new Set(players.flatMap(([, realm, guild]) => guild ? [guildKey({ name: guild, realm })] : []));
}

type GuildMember = Pick<MythicPlusMember, 'guild' | 'realm'>;

export function guildOf(member: GuildMember): MythicPlusGuild | undefined {
  return member.guild ? { name: member.guild, realm: member.realm } : undefined;
}

export function guildLadderLink(guild: MythicPlusGuild): string[] {
  return ['/mythic-plus', 'guild', realmSlug(guild.realm), guild.name];
}

export function inGuild(guild: MythicPlusGuild): (member: GuildMember) => boolean {
  const realm = realmSlug(guild.realm);
  return member => member.guild === guild.name && realmSlug(member.realm) === realm;
}

export function findGuild(characters: Iterable<GuildMember>, realm: string, name: string): MythicPlusGuild | undefined {
  const wantedRealm = realmSlug(realm);
  const folded = foldCase(name);
  let caseless: MythicPlusGuild | undefined;
  for (const character of characters) {
    if (!character.guild || realmSlug(character.realm) !== wantedRealm) {
      continue;
    }

    if (character.guild === name) {
      return { name, realm: character.realm };
    }
    if (!caseless && foldCase(character.guild) === folded) {
      caseless = { name: character.guild, realm: character.realm };
    }
  }

  return caseless;
}

export interface GuildLadderEntry {
  player: PlayerScore;
  rank: number;
  overallRank: number;
  overallPosition: number;
}

export function guildLadder(ranking: readonly PlayerScore[], guild: MythicPlusGuild): GuildLadderEntry[] {
  const isMember = inGuild(guild);
  const overall = playerRanks(ranking);
  const members: Array<Omit<GuildLadderEntry, 'rank'>> = [];
  ranking.forEach((player, index) => {
    if (isMember(player.member)) {
      members.push({ player, overallRank: overall[index], overallPosition: index + 1 });
    }
  });

  const ranks = playerRanks(members.map(member => member.player));
  return members.map((member, index) => ({ ...member, rank: ranks[index] }));
}

export function guildRankChanges(
  members: ReadonlyArray<{ key: string; rank: number; previousOverallRank?: number }>
): Map<string, number> {
  const returning = members
    .flatMap(({ key, rank, previousOverallRank: previous }) => previous === undefined ? [] : [{ key, rank, previous }])
    .sort((a, b) => a.previous - b.previous);

  const changes = new Map<string, number>();
  let previousRank = 0;
  returning.forEach((member, index) => {
    if (index === 0 || member.previous !== returning[index - 1].previous) {
      previousRank = index + 1;
    }
    changes.set(member.key, previousRank - member.rank);
  });
  return changes;
}

function foldCase(value: string): string {
  return value.normalize('NFC').toLocaleLowerCase();
}
