import { realmSlug } from '../../game/wow';
import { RaidBoss, RaidDifficulty, RaidFullClear, RaidGuild, RaidKill, RaidLogsIndex } from './raid-logs.types';
import { bossesInKillOrder, guildKey, logKey } from './raid-logs';
import { fastestKills, mostCommon } from './raid-progression';

export type ClearGroups = 'guilds' | 'all';

export interface RaidClearRun {
  key: string;
  guild?: RaidGuild;
  realm: string;
  faction: number;
  difficulty: RaidDifficulty;
  startedAt: number;
  endedAt: number;
  clearMs: number;
  wipes: number;
  kills: readonly RaidKill[];
  last: RaidKill;
}

export interface RankedClear extends RaidClearRun {
  rank: number;
}

export interface ClearSplit {
  kill: RaidKill;
  start: number;
  width: number;
}

export interface ClearFilter {
  groups?: ClearGroups;
  faction?: number;
  realm?: string;
}

export interface BossSpeedRecord {
  boss: RaidBoss;
  kill?: RaidKill;
}

export interface GuildSpeedRecords {
  clear?: RankedClear;
  bosses: BossSpeedRecord[];
}

export function guildSpeedRecords(index: Pick<RaidLogsIndex, 'bosses' | 'kills' | 'clears'>, difficulty: RaidDifficulty): GuildSpeedRecords {
  return {
    clear: rankClears(index.clears, difficulty)[0],
    bosses: bossesInKillOrder(index.bosses).map(boss => ({
      boss,
      kill: fastestKills(index.kills.filter(kill => kill.boss === boss && kill.difficulty === difficulty && kill.guild?.name))[0]
    }))
  };
}

export function clearRun(clear: RaidFullClear): RaidClearRun {
  const [first] = clear.kills;
  const last = clear.kills[clear.kills.length - 1];
  const guild = creditedGuild(clear.kills);
  const startedAt = first.killedAt - first.fightMs;
  return {
    key: logKey(last),
    guild,
    realm: guild?.realm ?? clear.realm,
    faction: guild?.faction ?? mostCommon(clear.kills.map(kill => kill.faction)) ?? last.faction,
    difficulty: clear.difficulty,
    startedAt,
    endedAt: last.killedAt,
    clearMs: last.killedAt - startedAt,
    wipes: clear.kills.reduce((sum, kill) => sum + kill.wipes, 0),
    kills: clear.kills,
    last
  };
}

function creditedGuild(kills: readonly RaidKill[]): RaidGuild | undefined {
  const guild = kills[0].guild;
  return guild?.name && kills.every(kill => kill.guild === guild) ? guild : undefined;
}

export function clearSplits(run: Pick<RaidClearRun, 'kills' | 'startedAt' | 'clearMs'>): ClearSplit[] {
  const percent = (milliseconds: number) => run.clearMs > 0 ? milliseconds / run.clearMs * 100 : 0;
  return run.kills.map(kill => ({
    kill,
    start: percent(kill.killedAt - kill.fightMs - run.startedAt),
    width: percent(kill.fightMs)
  }));
}

export function rankClears(clears: readonly RaidFullClear[], difficulty: RaidDifficulty, filter: ClearFilter = {}): RankedClear[] {
  const ranked = new Set<string>();
  return clears
    .filter(clear => clear.difficulty === difficulty)
    .map(clearRun)
    .sort((a, b) => a.clearMs - b.clearMs || a.endedAt - b.endedAt)
    .filter(run => {
      if (!run.guild) {
        return filter.groups === 'all';
      }
      const key = guildKey(run.guild);
      if (ranked.has(key)) {
        return false;
      }
      ranked.add(key);
      return true;
    })
    .filter(run => (filter.faction === undefined || run.faction === filter.faction)
      && (filter.realm === undefined || realmSlug(run.realm) === filter.realm))
    .map((run, index) => ({ ...run, rank: index + 1 }));
}

export function guildClears(clears: readonly RaidFullClear[], difficulty: RaidDifficulty, guild: RaidGuild): RaidClearRun[] {
  const key = guildKey(guild);
  return clears
    .filter(clear => clear.difficulty === difficulty)
    .map(clearRun)
    .filter(run => run.guild && guildKey(run.guild) === key);
}

export function characterClears(
  clears: readonly RaidFullClear[],
  difficulty: RaidDifficulty,
  kills: readonly Pick<RaidKill, 'realm' | 'logId'>[]
): RaidClearRun[] {
  const own = new Set(kills.map(logKey));
  return clears
    .filter(clear => clear.difficulty === difficulty && clear.kills.every(kill => own.has(logKey(kill))))
    .map(clearRun);
}

export function clearEndedBy(clears: readonly RaidFullClear[], kill: Pick<RaidKill, 'realm' | 'logId'>): RaidClearRun | undefined {
  const key = logKey(kill);
  const clear = clears.find(candidate => logKey(candidate.kills[candidate.kills.length - 1]) === key);
  return clear && clearRun(clear);
}
