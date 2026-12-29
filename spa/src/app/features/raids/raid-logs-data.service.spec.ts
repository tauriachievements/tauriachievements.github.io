import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RaidLogsDataService } from './raid-logs-data.service';
import { RaidLogsIndexFile, RaidLootFile, RaidTraitsFile } from './raid-logs.types';
import { bossFile, indexFile } from './raid-logs.fixture';
import { DataFileService } from '../../core/data-file.service';

const flagged: RaidLogsIndexFile = { ...indexFile, invalidLogs: [['Tauri', 11, 'Invalid log, bug abusing']] };

const traitsFile: RaidTraitsFile = {
  version: 1,
  bosses: ['nythendra'],
  difficulties: ['mythic'],
  players: [['Sósa', 'Evermoon', 8]],
  rows: [[0, 64, 0, 0, 880, 54, 600_000, 400_000, 'Tauri', 10, 1_000]]
};

const lootFile: RaidLootFile = {
  version: 1,
  bosses: ['nythendra'],
  difficulties: ['mythic'],
  encounters: [[0, 0, 1, 20, 1, 'Tauri', 10]],
  drops: [[0, 139236, 1, 1, 1, 'Tauri', 10, 'Tauri', 10, 1_000]]
};

class FakeDataFiles {
  fetchJson<T>(path: string): Observable<T> {
    if (path === 'raid-log-data/index.json') {
      return of(flagged as T);
    }
    if (path === 'assets/data/raid-traits.snapshot.json') {
      return of(traitsFile as T);
    }
    if (path === 'assets/data/raid-loot.snapshot.json') {
      return of(lootFile as T);
    }
    return path === 'raid-log-data/nythendra-mythic.json' ? of(bossFile as T) : throwError(() => new Error(`No ${path}`));
  }

  refresh(): void {}
}

function service(): RaidLogsDataService {
  TestBed.configureTestingModule({ providers: [{ provide: DataFileService, useValue: new FakeDataFiles() }] });
  return TestBed.inject(RaidLogsDataService);
}

describe('RaidLogsDataService with an invalid log', () => {
  it('leaves the invalid kill out of the boss kills and gives it apart', async () => {
    const data = service();
    const index = await firstValueFrom(data.index());
    const [nythendra] = index.bosses;
    const mythic = index.difficulties[2];

    expect((await firstValueFrom(data.bossKills(index, nythendra, mythic))).map(kill => kill.logId)).toEqual([10]);
    expect((await firstValueFrom(data.difficultyKills(index, mythic))).map(kill => kill.logId)).toEqual([10]);
    expect((await firstValueFrom(data.invalidBossKills(index, nythendra, mythic))).map(kill => [kill.logId, kill.invalid]))
      .toEqual([[11, 'Invalid log, bug abusing']]);
  });

  it('still finds the invalid log, marked with its reason', async () => {
    const found = await firstValueFrom(service().findKill('tauri', 11));

    expect(found.kill?.invalid).toBe('Invalid log, bug abusing');
    expect(found.details).toMatchObject({ logId: 11, invalid: 'Invalid log, bug abusing' });
    expect(found.details?.members).toHaveLength(3);
  });
});

describe('RaidLogsDataService trait samples', () => {
  it('reads the traits snapshot against the raid index', async () => {
    const [sample, ...rest] = await firstValueFrom(service().traitSamples());

    expect(rest).toEqual([]);
    expect(sample).toMatchObject({ key: 'evermoon/Sósa', traits: 54, relative: 1.5, logId: 10 });
    expect(sample.boss.slug).toBe('nythendra');
    expect(sample.difficulty.slug).toBe('mythic');
    expect(sample.spec.name).toBe('Frost');
  });
});

describe('RaidLogsDataService loot', () => {
  it('reads the loot snapshot against the raid index', async () => {
    const { encounters, drops } = await firstValueFrom(service().loot());

    expect(encounters.map(encounter => [encounter.boss.slug, encounter.difficulty.slug, encounter.kills])).toEqual([['nythendra', 'mythic', 1]]);
    expect(drops.map(drop => [drop.item.name, drop.dropped, drop.type?.label])).toEqual([['Grubby Silver Ring', 1, 'Ring']]);
  });
});
