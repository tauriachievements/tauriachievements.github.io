import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Player, PlayerRankingField, PlayerRankings } from '../../players/character.model';
import { LadderRow, LadderSort } from './ladder.types';
import { DataSyncService, PlayerDataset } from '../../players/data-sync.service';
import { samePlaceBy, sharedPlaces } from '../../shared/places';

export interface LadderQuery {
  realm?: string;
  faction?: string;
  playerClass?: number;
  search?: string;
  limit: number;
}

export interface RankedLadderPlayer extends Player {
  achievementRank: number;
  honorableKillRank: number;
}

interface IndexedLadderPlayer {
  player: Player;
  nameLower: string;
  guildLower: string;
}

type DeltaField = keyof Pick<
  Player,
  'achievementPointsDelta' | 'honorableKillsDelta' | 'appearanceCountDelta' | 'achievementsTotalDelta' | 'playedTimeDelta' | 'mountCountDelta'
>;
type RankDeltaField = keyof Pick<
  Player,
  'achievementRankDelta' | 'honorableKillsRankDelta' | 'appearanceRankDelta' | 'achievementsTotalRankDelta' | 'playedTimeRankDelta' | 'mountRankDelta'
>;

const DELTA_FIELD: Readonly<Record<PlayerRankingField, DeltaField | undefined>> = {
  achievementPoints: 'achievementPointsDelta',
  honorableKills: 'honorableKillsDelta',
  appearanceCount: 'appearanceCountDelta',
  achievementsTotal: 'achievementsTotalDelta',
  playedTime: 'playedTimeDelta',
  ilvl: undefined,
  mountCount: 'mountCountDelta'
};

const RANK_DELTA_FIELD: Readonly<Record<LadderSort, RankDeltaField | undefined>> = {
  achievementPoints: 'achievementRankDelta',
  honorableKills: 'honorableKillsRankDelta',
  appearanceCount: 'appearanceRankDelta',
  achievementsTotal: 'achievementsTotalRankDelta',
  playedTime: 'playedTimeRankDelta',
  ilvl: undefined,
  mountCount: 'mountRankDelta'
};

@Injectable({ providedIn: 'root' })
export class LadderService {
  private readonly dataSyncService = inject(DataSyncService);
  private indexedSource?: Player[];
  private indexedPlayers: IndexedLadderPlayer[] = [];
  private readonly sortedIndexes = new Map<LadderSort, IndexedLadderPlayer[]>();
  private readonly sortedPlaces = new Map<LadderSort, number[]>();

  getLadder(sort: LadderSort, query: LadderQuery): Observable<LadderRow[]> {
    return this.dataSyncService.getDataset().pipe(
      map((dataset) => {
        const sortedPlayers = this.getSortedIndex(dataset, sort);

        return this.hasCohortFilter(query)
          ? this.collectFilteredPage(sortedPlayers, sort, dataset.rankings, query)
          : this.collectPage(sortedPlayers, this.getPlaces(dataset, sort), query);
      })
    );
  }

  getRankedPlayer(name: string, realm: string): Observable<RankedLadderPlayer | undefined> {
    const nameLower = name.trim().toLowerCase();
    const realmLower = realm.trim().toLowerCase();

    return this.dataSyncService.getDataset().pipe(
      map((dataset) => {
        const byPoints = this.findRank(dataset, 'achievementPoints', nameLower, realmLower);
        const byKills = this.findRank(dataset, 'honorableKills', nameLower, realmLower);

        if (!byPoints || !byKills) {
          return undefined;
        }

        return {
          ...byPoints.player,
          achievementRank: byPoints.rank,
          honorableKillRank: byKills.rank
        };
      })
    );
  }

  private findRank(
    dataset: PlayerDataset,
    sort: LadderSort,
    nameLower: string,
    realmLower: string
  ): { player: Player; rank: number } | undefined {
    const players = this.getSortedIndex(dataset, sort);
    for (let index = 0; index < players.length; index++) {
      const player = players[index];
      if (player.nameLower === nameLower && player.player.realm.toLowerCase() === realmLower) {
        return { player: player.player, rank: this.getPlaces(dataset, sort)[index] };
      }
    }

    return undefined;
  }

  private getPlaces(dataset: PlayerDataset, sort: LadderSort): number[] {
    const sorted = this.getSortedIndex(dataset, sort);
    let places = this.sortedPlaces.get(sort);
    if (!places) {
      places = ladderPlaces(sorted, sort);
      this.sortedPlaces.set(sort, places);
    }

    return places;
  }

  private getSortedIndex(dataset: PlayerDataset, sort: LadderSort): IndexedLadderPlayer[] {
    if (this.indexedSource !== dataset.players) {
      this.indexedSource = dataset.players;
      this.indexedPlayers = dataset.players.map((player) => ({
        player,
        nameLower: player.name.toLowerCase(),
        guildLower: player.guild.toLowerCase()
      }));
      this.sortedIndexes.clear();
      this.sortedPlaces.clear();
    }

    let sorted = this.sortedIndexes.get(sort);
    if (!sorted) {
      const fields = sort === 'achievementPoints' ? [] : dataset.rankings?.[sort] ?? [];
      sorted = fields.length === 0
        ? this.indexedPlayers
        : [...this.indexedPlayers].sort((left, right) => compareByFields(left.player, right.player, fields));
      this.sortedIndexes.set(sort, sorted);
    }

    return sorted;
  }

  private collectFilteredPage(
    sortedPlayers: IndexedLadderPlayer[],
    sort: LadderSort,
    rankings: PlayerRankings | undefined,
    query: LadderQuery
  ): LadderRow[] {
    const cohort = sortedPlayers.filter((player) => this.matchesFilters(player, query, undefined));
    const places = ladderPlaces(cohort, sort);
    const rankDeltaField = RANK_DELTA_FIELD[sort];
    const rankDeltaByKey = rankDeltaField
      ? this.buildCohortRankDeltas(cohort, places, rankings?.[sort] ?? [sort])
      : new Map<string, number>();
    const normalizedSearch = query.search?.trim().toLowerCase();

    const visible = this.collectRanked(cohort, places, query.limit, (player) => this.matchesSearch(player, normalizedSearch));

    return rankDeltaField
      ? visible.map(({ player, rank }) => ({
        player: { ...player, [rankDeltaField]: rankDeltaByKey.get(this.getPlayerKey(player)) ?? 0 },
        rank
      }))
      : visible;
  }

  private buildCohortRankDeltas(
    cohort: IndexedLadderPlayer[],
    places: readonly number[],
    fields: readonly PlayerRankingField[]
  ): Map<string, number> {
    const currentRank = new Map<string, number>();
    cohort.forEach((player, index) => {
      currentRank.set(this.getPlayerKey(player.player), places[index]);
    });

    const previousOrder = cohort
      .filter((player) => !player.player.isNewCharacter)
      .sort((left, right) =>
        compareByFields(left.player, right.player, fields, previousValue)
        || this.getPlayerKey(left.player).localeCompare(this.getPlayerKey(right.player)));
    const previousPlaces = ladderPlaces(previousOrder, fields[0], previousValue);

    const previousRank = new Map<string, number>();
    previousOrder.forEach((player, index) => {
      previousRank.set(this.getPlayerKey(player.player), previousPlaces[index]);
    });

    const rankDeltaByKey = new Map<string, number>();
    for (const { player } of cohort) {
      const key = this.getPlayerKey(player);
      const previous = previousRank.get(key);
      const current = currentRank.get(key) ?? 0;
      rankDeltaByKey.set(key, previous && current ? previous - current : 0);
    }

    return rankDeltaByKey;
  }

  private hasCohortFilter(query: LadderQuery): boolean {
    const realmActive = !!query.realm && query.realm !== 'All Realms';
    const factionActive = !!query.faction && query.faction !== 'All Factions';
    const classActive = query.playerClass !== undefined && query.playerClass !== null && !Number.isNaN(query.playerClass);

    return realmActive || factionActive || classActive;
  }

  private collectPage(players: IndexedLadderPlayer[], places: readonly number[], query: LadderQuery): LadderRow[] {
    const normalizedSearch = query.search?.trim().toLowerCase();

    return this.collectRanked(players, places, query.limit, (player) => this.matchesFilters(player, query, normalizedSearch));
  }

  private collectRanked(
    ladder: IndexedLadderPlayer[],
    places: readonly number[],
    limit: number,
    matches: (player: IndexedLadderPlayer) => boolean
  ): LadderRow[] {
    const safeLimit = this.safeLimit(limit);
    const rows: LadderRow[] = [];

    for (let index = 0; index < ladder.length && rows.length < safeLimit; index++) {
      if (matches(ladder[index])) {
        rows.push({ player: ladder[index].player, rank: places[index] });
      }
    }

    return rows;
  }

  private safeLimit(limit: number): number {
    return Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
  }

  private matchesFilters(player: IndexedLadderPlayer, query: LadderQuery, normalizedSearch: string | undefined): boolean {
    const { realm, faction, playerClass } = query;

    if (realm && realm !== 'All Realms' && player.player.realm !== realm) {
      return false;
    }

    if (faction && faction !== 'All Factions' && player.player.faction !== faction) {
      return false;
    }

    if (playerClass !== undefined && playerClass !== null && !Number.isNaN(playerClass) && player.player.class !== playerClass) {
      return false;
    }

    return this.matchesSearch(player, normalizedSearch);
  }

  private matchesSearch(player: IndexedLadderPlayer, normalizedSearch: string | undefined): boolean {
    return !normalizedSearch
      || player.nameLower.includes(normalizedSearch)
      || player.guildLower.includes(normalizedSearch);
  }

  private getPlayerKey(player: Player): string {
    return `${player.realm}::${player.name}`;
  }
}

function currentValue(player: Player, field: PlayerRankingField): number {
  return player[field];
}

function previousValue(player: Player, field: PlayerRankingField): number {
  const deltaField = DELTA_FIELD[field];
  return deltaField ? player[field] - player[deltaField] : player[field];
}

function ladderPlaces(
  ladder: readonly IndexedLadderPlayer[],
  field: PlayerRankingField,
  valueOf: (player: Player, field: PlayerRankingField) => number = currentValue
): number[] {
  return sharedPlaces(ladder, samePlaceBy((entry) => valueOf(entry.player, field)));
}

function compareByFields(
  left: Player,
  right: Player,
  fields: readonly PlayerRankingField[],
  valueOf: (player: Player, field: PlayerRankingField) => number = currentValue
): number {
  for (const field of fields) {
    const difference = valueOf(right, field) - valueOf(left, field);
    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}
