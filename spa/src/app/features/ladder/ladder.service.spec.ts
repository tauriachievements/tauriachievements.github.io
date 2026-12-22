import { describe, it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { LadderQuery, LadderService, RankedLadderPlayer } from './ladder.service';
import { LadderRow, LadderSort } from './ladder.types';
import { Player, PlayerRankings } from '../../players/character.model';
import { DataSyncService } from '../../players/data-sync.service';
import { makePlayer } from '../../players/player.fixture';

const RANKINGS: PlayerRankings = {
  achievementPoints: ['achievementPoints', 'honorableKills'],
  honorableKills: ['honorableKills', 'achievementPoints'],
  achievementsTotal: ['achievementsTotal', 'achievementPoints', 'honorableKills'],
  playedTime: ['playedTime', 'achievementPoints', 'honorableKills'],
  appearanceCount: ['appearanceCount', 'achievementPoints', 'honorableKills'],
  ilvl: ['ilvl', 'achievementPoints', 'honorableKills'],
  mountCount: ['mountCount', 'achievementPoints', 'honorableKills']
};

function serviceWith(players: Player[]): LadderService {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: DataSyncService, useValue: { getDataset: () => of({ players, rankings: RANKINGS }) } }
    ]
  });

  return TestBed.inject(LadderService);
}

function collectRows(service: LadderService, sort: LadderSort, query: Partial<LadderQuery> = {}): LadderRow[] {
  let result: LadderRow[] = [];
  service.getLadder(sort, { limit: 100, ...query }).subscribe((value) => (result = value));
  return result;
}

function collect(service: LadderService, sort: LadderSort, query: Partial<LadderQuery> = {}): Player[] {
  return collectRows(service, sort, query).map((row) => row.player);
}

function rankByName(rows: LadderRow[]): Record<string, number> {
  return Object.fromEntries(rows.map((row) => [row.player.name, row.rank]));
}

function cohortFixture(): Player[] {
  return [
    makePlayer({ name: 'A', class: 2, achievementPoints: 1000, achievementPointsDelta: 0, achievementRankDelta: 50 }),
    makePlayer({ name: 'M', class: 8, achievementPoints: 950, achievementPointsDelta: 0, achievementRankDelta: 50 }),
    makePlayer({ name: 'B', class: 2, achievementPoints: 900, achievementPointsDelta: 200, achievementRankDelta: 99 }),
    makePlayer({ name: 'C', class: 2, achievementPoints: 800, achievementPointsDelta: 0, achievementRankDelta: -7 })
  ];
}

function rankDeltaByName(rows: Player[]): Record<string, number> {
  return Object.fromEntries(rows.map((row) => [row.name, row.achievementRankDelta]));
}

describe('LadderService rank movement with shared places', () => {
  it('measures the movement inside a filter between shared places, now and before', () => {
    const players = [
      makePlayer({ name: 'Steady', class: 2, achievementPoints: 1000, achievementPointsDelta: 0 }),
      makePlayer({ name: 'Climber', class: 2, achievementPoints: 1000, achievementPointsDelta: 100 }),
      makePlayer({ name: 'Passed', class: 2, achievementPoints: 950, achievementPointsDelta: 0 }),
      makePlayer({ name: 'Other', class: 8, achievementPoints: 990, achievementPointsDelta: 0 })
    ];

    expect(rankDeltaByName(collect(serviceWith(players), 'achievementPoints', { playerClass: 2 })))
      .toEqual({ Steady: 0, Climber: 2, Passed: -1 });
  });
});

describe('LadderService rank movement', () => {
  it('recomputes the rank delta within a class filter', () => {
    const rows = collect(serviceWith(cohortFixture()), 'achievementPoints', { playerClass: 2 });

    expect(rows.map((row) => row.name)).toEqual(['A', 'B', 'C']);
    expect(rankDeltaByName(rows)).toEqual({ A: 0, B: 1, C: -1 });
  });

  it('keeps the precomputed global rank delta when no population filter is active', () => {
    const rows = collect(serviceWith(cohortFixture()), 'achievementPoints');

    expect(rankDeltaByName(rows)).toEqual({ A: 50, M: 50, B: 99, C: -7 });
  });

  it('does not recompute for a search-only query (search does not define a cohort)', () => {
    const rows = collect(serviceWith(cohortFixture()), 'achievementPoints', { search: 'B' });

    expect(rows.map((row) => row.name)).toEqual(['B']);
    expect(rows[0].achievementRankDelta).toBe(99);
  });

  it('narrows visible rows by search while still ranking against the full cohort', () => {
    const rows = collect(serviceWith(cohortFixture()), 'achievementPoints', { playerClass: 2, search: 'B' });

    expect(rows.map((row) => row.name)).toEqual(['B']);
    expect(rows[0].achievementRankDelta).toBe(1);
  });

  it('gives a brand-new character no rank movement and does not disturb stable players', () => {
    const players = [
      makePlayer({ name: 'A', class: 2, achievementPoints: 1000, achievementPointsDelta: 0 }),
      makePlayer({ name: 'C', class: 2, achievementPoints: 800, achievementPointsDelta: 0 }),
      makePlayer({ name: 'New', class: 2, achievementPoints: 700, achievementPointsDelta: 0, isNewCharacter: true })
    ];
    const rows = collect(serviceWith(players), 'achievementPoints', { playerClass: 2 });

    expect(rankDeltaByName(rows)).toEqual({ A: 0, C: 0, New: 0 });
  });

  it('filters the returned cohort to the requested class', () => {
    const rows = collect(serviceWith(cohortFixture()), 'achievementPoints', { playerClass: 2 });

    expect(rows.every((row) => row.class === 2)).toBe(true);
  });

  it('recomputes the honorable-kills rank delta within a class filter', () => {
    const players = [
      makePlayer({ name: 'A', class: 2, honorableKills: 1000, honorableKillsDelta: 0, honorableKillsRankDelta: 42 }),
      makePlayer({ name: 'B', class: 2, honorableKills: 900, honorableKillsDelta: 200, honorableKillsRankDelta: 42 }),
      makePlayer({ name: 'C', class: 2, honorableKills: 800, honorableKillsDelta: 0, honorableKillsRankDelta: 42 })
    ];
    const rows = collect(serviceWith(players), 'honorableKills', { playerClass: 2 });

    expect(rows.map((row) => row.name)).toEqual(['A', 'B', 'C']);
    expect(Object.fromEntries(rows.map((row) => [row.name, row.honorableKillsRankDelta]))).toEqual({ A: 0, B: 1, C: -1 });
  });

  it('sorts appearances and recomputes appearance rank delta within a class filter', () => {
    const players = [
      makePlayer({ name: 'A', class: 2, appearanceCount: 1000, appearanceCountDelta: 0, appearanceRankDelta: 42 }),
      makePlayer({ name: 'B', class: 2, appearanceCount: 900, appearanceCountDelta: 200, appearanceRankDelta: 42 }),
      makePlayer({ name: 'C', class: 2, appearanceCount: 800, appearanceCountDelta: 0, appearanceRankDelta: 42 })
    ];
    const rows = collect(serviceWith(players), 'appearanceCount', { playerClass: 2 });

    expect(rows.map((row) => row.name)).toEqual(['A', 'B', 'C']);
    expect(Object.fromEntries(rows.map((row) => [row.name, row.appearanceRankDelta]))).toEqual({ A: 0, B: 1, C: -1 });
  });

  it('sorts mounts and recomputes mount rank delta within a class filter', () => {
    const players = [
      makePlayer({ name: 'A', class: 2, achievementPoints: 900, mountCount: 120, mountCountDelta: 0, mountRankDelta: 7 }),
      makePlayer({ name: 'M', class: 8, achievementPoints: 950, mountCount: 400, mountCountDelta: 0, mountRankDelta: 7 }),
      makePlayer({ name: 'B', class: 2, achievementPoints: 1000, mountCount: 300, mountCountDelta: 200, mountRankDelta: 7 })
    ];
    const rows = collect(serviceWith(players), 'mountCount', { playerClass: 2 });

    expect(rows.map((row) => row.name)).toEqual(['B', 'A']);
    expect(Object.fromEntries(rows.map((row) => [row.name, row.mountRankDelta]))).toEqual({ B: 1, A: -1 });
  });
});

describe('LadderService ranks', () => {
  it('numbers the unfiltered ladder by position', () => {
    expect(rankByName(collectRows(serviceWith(cohortFixture()), 'achievementPoints'))).toEqual({ A: 1, M: 2, B: 3, C: 4 });
  });

  it('gives each search match its ladder rank instead of renumbering from 1', () => {
    const rows = collectRows(serviceWith(cohortFixture()), 'achievementPoints', { search: 'c' });

    expect(rankByName(rows)).toEqual({ C: 4 });
  });

  it('ranks a match found through its guild name at its ladder place', () => {
    const players = [
      makePlayer({ name: 'Morron', guild: 'Echo', achievementPoints: 300 }),
      makePlayer({ name: 'Kegor', guild: 'Echo', achievementPoints: 200 }),
      makePlayer({ name: 'Nudal', guild: 'Forlorn', achievementPoints: 100 })
    ];

    expect(rankByName(collectRows(serviceWith(players), 'achievementPoints', { search: 'or' })))
      .toEqual({ Morron: 1, Kegor: 2, Nudal: 3 });
    expect(rankByName(collectRows(serviceWith(players), 'achievementPoints', { search: 'forlorn' })))
      .toEqual({ Nudal: 3 });
  });

  it('gives a filter plus a search the rank inside the filtered ladder', () => {
    const rows = collectRows(serviceWith(cohortFixture()), 'achievementPoints', { playerClass: 2, search: 'c' });

    expect(rankByName(rows)).toEqual({ C: 3 });
  });

  it('ranks a search on another sort by that sort', () => {
    const players = [
      makePlayer({ name: 'Alpha', achievementPoints: 300, playedTime: 10 }),
      makePlayer({ name: 'Bravo', achievementPoints: 200, playedTime: 50 }),
      makePlayer({ name: 'Charlie', achievementPoints: 100, playedTime: 30 })
    ];

    expect(rankByName(collectRows(serviceWith(players), 'playedTime', { search: 'alpha' }))).toEqual({ Alpha: 3 });
  });

  it('keeps ladder ranks when the page size cuts the matches short', () => {
    const rows = collectRows(serviceWith(cohortFixture()), 'achievementPoints', { search: 'm', limit: 1 });

    expect(rankByName(rows)).toEqual({ M: 2 });
  });

  function tiedFixture(): Player[] {
    return [
      makePlayer({ name: 'Fiendstorm', class: 2, achievementPoints: 20205, honorableKills: 50176, ilvl: 886 }),
      makePlayer({ name: 'Quro', class: 2, achievementPoints: 20205, honorableKills: 37374, ilvl: 883 }),
      makePlayer({ name: 'Farbiosa', class: 8, achievementPoints: 20185, honorableKills: 36717, ilvl: 886 }),
      makePlayer({ name: 'Rem', class: 2, achievementPoints: 20070, honorableKills: 10, ilvl: 880 })
    ];
  }

  it('gives players with the same value of the ranking the same rank, and skips the places they take', () => {
    expect(rankByName(collectRows(serviceWith(tiedFixture()), 'achievementPoints')))
      .toEqual({ Fiendstorm: 1, Quro: 1, Farbiosa: 3, Rem: 4 });
    expect(rankByName(collectRows(serviceWith(tiedFixture()), 'ilvl')))
      .toEqual({ Fiendstorm: 1, Farbiosa: 1, Quro: 3, Rem: 4 });
  });

  it('keeps a shared rank for a search match and inside a filter', () => {
    expect(rankByName(collectRows(serviceWith(tiedFixture()), 'achievementPoints', { search: 'quro' }))).toEqual({ Quro: 1 });
    expect(rankByName(collectRows(serviceWith(tiedFixture()), 'ilvl', { playerClass: 2 })))
      .toEqual({ Fiendstorm: 1, Quro: 2, Rem: 3 });
    expect(rankByName(collectRows(serviceWith(tiedFixture()), 'achievementPoints', { playerClass: 2, search: 'rem' }))).toEqual({ Rem: 3 });
  });
});

describe('LadderService limits', () => {
  it('returns at most the requested number of rows in the unfiltered view', () => {
    expect(collect(serviceWith(cohortFixture()), 'achievementPoints', { limit: 2 }).map((row) => row.name)).toEqual(['A', 'M']);
  });

  it('limits within a filtered cohort', () => {
    const rows = collect(serviceWith(cohortFixture()), 'achievementPoints', { playerClass: 2, limit: 2 });

    expect(rows.map((row) => row.name)).toEqual(['A', 'B']);
  });
});

describe('LadderService rankings', () => {
  it('orders by the shipped ranking and keeps achievement-point order for full ties', () => {
    const players = [
      makePlayer({ name: 'Alpha', achievementPoints: 300, playedTime: 10 }),
      makePlayer({ name: 'Bravo', achievementPoints: 200, playedTime: 50 }),
      makePlayer({ name: 'Charlie', achievementPoints: 200, playedTime: 50 })
    ];

    expect(collect(serviceWith(players), 'playedTime').map((row) => row.name)).toEqual(['Bravo', 'Charlie', 'Alpha']);
  });

  it('does not reorder or copy players for the achievement-point ladder', () => {
    const players = [makePlayer({ name: 'First' }), makePlayer({ name: 'Second', achievementPoints: 999 })];

    const rows = collect(serviceWith(players), 'achievementPoints');

    expect(rows.map((row) => row.name)).toEqual(['First', 'Second']);
    expect(rows[0]).toBe(players[0]);
  });
});

describe('LadderService.getRankedPlayer', () => {
  function rankedFixture(): Player[] {
    return [
      makePlayer({ name: 'Top', realm: 'Tauri', achievementPoints: 1000, honorableKills: 10 }),
      makePlayer({ name: 'Mid', realm: 'Evermoon', achievementPoints: 900, honorableKills: 50 }),
      makePlayer({ name: 'Low', realm: 'Tauri', achievementPoints: 800, honorableKills: 90 })
    ];
  }

  function resolve(service: LadderService, name: string, realm: string): RankedLadderPlayer | undefined {
    let result: RankedLadderPlayer | undefined;
    service.getRankedPlayer(name, realm).subscribe((value) => (result = value));
    return result;
  }

  it('returns the global achievement and honorable-kill ranks for a player', () => {
    const player = resolve(serviceWith(rankedFixture()), 'Mid', 'Evermoon');

    expect(player?.achievementRank).toBe(2);
    expect(player?.honorableKillRank).toBe(2);
  });

  it('ranks the highest honorable kills as rank 1 independently of achievement order', () => {
    const player = resolve(serviceWith(rankedFixture()), 'Low', 'Tauri');

    expect(player?.achievementRank).toBe(3);
    expect(player?.honorableKillRank).toBe(1);
  });

  it('matches name and realm case-insensitively', () => {
    const player = resolve(serviceWith(rankedFixture()), 'top', 'tauri');

    expect(player?.name).toBe('Top');
    expect(player?.achievementRank).toBe(1);
  });

  it('returns undefined when the character is not on the ladder', () => {
    expect(resolve(serviceWith(rankedFixture()), 'Ghost', 'Tauri')).toBeUndefined();
  });

  it('shares the rank of a player above on the same points, and returns the player asked for', () => {
    const players = [
      makePlayer({ name: 'Top', realm: 'Tauri', achievementPoints: 1000, honorableKills: 10 }),
      makePlayer({ name: 'Twin', realm: 'Tauri', achievementPoints: 1000, honorableKills: 5 }),
      makePlayer({ name: 'Low', realm: 'Tauri', achievementPoints: 800, honorableKills: 5 })
    ];
    const twin = resolve(serviceWith(players), 'Twin', 'Tauri');

    expect(twin?.name).toBe('Twin');
    expect(twin?.achievementRank).toBe(1);
    expect(twin?.honorableKillRank).toBe(2);
    expect(resolve(serviceWith(players), 'Low', 'Tauri')?.honorableKillRank).toBe(2);
  });
});
