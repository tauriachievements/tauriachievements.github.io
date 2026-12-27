import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RaidBossFile, RaidLogsIndexFile, RaidMemberEntry } from './raid-logs.types';
import { RaidLogsTrinketsPageComponent } from './raid-logs-trinkets-page.component';
import { indexFile } from './raid-logs.fixture';
import { DataFileService } from '../../core/data-file.service';

const journalOrder: RaidLogsIndexFile = {
  ...indexFile,
  bosses: [...indexFile.bosses, { id: 1841, slug: 'ursoc', name: 'Ursoc' }],
  logs: [
    ['Tauri', 10, 0, 16, 1_000, 300_000, 0, 1, 0, 0, 20],
    ['Tauri', 11, 1, 16, 2_000, 300_000, 0, 1, 0, 0, 20],
    ['Tauri', 12, 2, 16, 3_000, 300_000, 0, 1, 0, 0, 20]
  ]
};

const fire = (player: number, trinkets: number[]): RaidMemberEntry => [player, 63, 870, 150_000_000, 0, 0, 0, 0, 0, 0, '', trinkets];

const bossFile = (boss: string, logId: number, members: RaidMemberEntry[]): RaidBossFile => ({
  version: 1,
  boss,
  difficulty: 'mythic',
  guilds: [['Miracle', 'Evermoon', 1, 3676]],
  players: [['Kael', 'Tauri', 8, 1, 0, ''], ['Sósa', 'Evermoon', 8, 10, 0, '']],
  trinkets: [[1, 870, 'Bough of Corruption', 4, 'bough'], [2, 870, 'Swarming Plaguehive', 4, 'plaguehive']],
  logs: [['Tauri', logId, logId * 100, 300_000, 0, 1, 0, 0, 0, members, []]]
});

const files: Record<string, unknown> = {
  'raid-log-data/index.json': journalOrder,
  'raid-log-data/nythendra-mythic.json': bossFile('nythendra', 10, [fire(0, [0]), fire(1, [0, 1])]),
  'raid-log-data/ilgynoth-mythic.json': bossFile('ilgynoth', 11, [fire(0, [1])]),
  'raid-log-data/ursoc-mythic.json': bossFile('ursoc', 12, [fire(0, [0])])
};

class FakeDataFiles {
  fetchJson<T>(path: string): Observable<T> {
    return path in files ? of(files[path] as T) : throwError(() => new Error(`No ${path}`));
  }

  refresh(): void {}
}

async function open(url: string) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'raid-logs/trinkets', component: RaidLogsTrinketsPageComponent }]),
      provideLocationMocks(),
      { provide: DataFileService, useValue: new FakeDataFiles() }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, RaidLogsTrinketsPageComponent);
  harness.detectChanges();
  return harness.routeNativeElement as HTMLElement;
}

const texts = (element: HTMLElement, selector: string) =>
  [...element.querySelectorAll(selector)].map(found => found.textContent?.replace(/\s+/g, ' ').trim());

describe('RaidLogsTrinketsPageComponent boss order', () => {
  it('lists the boss dropdown in the order raiders kill the bosses', async () => {
    const element = await open('/raid-logs/trinkets');

    expect(texts(element, '#trinketBossMenu .dropdown-option')).toEqual(['All bosses', 'Nythendra', 'Ursoc', "Il'gynoth"]);
  });

  it('lists the trinkets per boss in that order, each share under its own boss', async () => {
    const element = await open('/raid-logs/trinkets?spec=63');

    expect(texts(element, '.heatmap thead .heat-boss')).toEqual(['Nythendra', 'Ursoc', "Il'gynoth"]);
    expect(texts(element, '.heatmap tbody tr:first-child .heat-name')).toEqual(['Bough of Corruption']);
    expect(texts(element, '.heatmap tbody tr:first-child .heat-cell')).toEqual(['100%', '100%', '0%']);
    expect(texts(element, '.heatmap tfoot td')).toEqual(['2', '1', '1']);
  });
});
