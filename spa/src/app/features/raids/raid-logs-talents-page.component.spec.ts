import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RaidBossFile, RaidLogsIndexFile, RaidMemberEntry, RaidTalentsFile } from './raid-logs.types';
import { RaidLogsTalentsPageComponent } from './raid-logs-talents-page.component';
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

const talentsFile: RaidTalentsFile = {
  version: 1,
  specs: [[63, [[[1, 'Pyromaniac', 'pyro'], [2, 'Conflagration', 'conflagration'], [3, 'Firestarter', 'firestarter']]]]]
};

const fire = (player: number, talents: string): RaidMemberEntry => [player, 63, 870, 150_000_000, 0, 0, 0, 0, 0, 0, talents];

const bossFile = (boss: string, logId: number, members: RaidMemberEntry[]): RaidBossFile => ({
  version: 1,
  boss,
  difficulty: 'mythic',
  guilds: [['Miracle', 'Evermoon', 1, 3676]],
  players: [['Kael', 'Tauri', 8, 1, 0, ''], ['Sósa', 'Evermoon', 8, 10, 0, '']],
  logs: [['Tauri', logId, logId * 100, 300_000, 0, 1, 0, 0, 0, members, []]]
});

const files: Record<string, unknown> = {
  'raid-log-data/index.json': journalOrder,
  'raid-log-data/talents.json': talentsFile,
  'raid-log-data/talent-tooltips.json': { version: 1, spells: [] },
  'raid-log-data/nythendra-mythic.json': bossFile('nythendra', 10, [fire(0, '0'), fire(1, '1')]),
  'raid-log-data/ilgynoth-mythic.json': bossFile('ilgynoth', 11, [fire(0, '1')]),
  'raid-log-data/ursoc-mythic.json': bossFile('ursoc', 12, [fire(0, '0')])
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
      provideRouter([{ path: 'raid-logs/talents', component: RaidLogsTalentsPageComponent }]),
      provideLocationMocks(),
      { provide: DataFileService, useValue: new FakeDataFiles() }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, RaidLogsTalentsPageComponent);
  harness.detectChanges();
  return harness.routeNativeElement as HTMLElement;
}

const texts = (element: HTMLElement, selector: string) =>
  [...element.querySelectorAll(selector)].map(found => found.textContent?.replace(/\s+/g, ' ').trim());

describe('RaidLogsTalentsPageComponent boss order', () => {
  it('lists the boss picker in the order raiders kill the bosses', async () => {
    const element = await open('/raid-logs/talents');

    expect(texts(element, '.boss-picker .boss-pick span:last-child')).toEqual(['All bosses', 'Nythendra', 'Ursoc', "Il'gynoth"]);
  });

  it('lists the talents per boss in that order, each share under its own boss', async () => {
    const element = await open('/raid-logs/talents?spec=63');

    expect(texts(element, '.heatmap thead .heat-boss')).toEqual(['Nythendra', 'Ursoc', "Il'gynoth"]);
    expect(texts(element, '.heatmap tbody tr:first-child .heat-cell')).toEqual(['50%', '100%', '0%']);
    expect(texts(element, '.heatmap tfoot td')).toEqual(['2', '1', '1']);
  });
});
