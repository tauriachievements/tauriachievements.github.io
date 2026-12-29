import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { DataFileService } from '../../core/data-file.service';
import { RaidLogPageComponent } from './raid-log-page.component';
import { RaidBossFile, RaidLogsIndexFile, RaidMemberEntry } from './raid-logs.types';

const index: RaidLogsIndexFile = {
  version: 2,
  generatedAt: '2026-11-24T12:00:00Z',
  raid: { id: 1520, slug: 'emerald-nightmare', name: 'The Emerald Nightmare' },
  difficulties: [{ id: 16, slug: 'mythic', name: 'Mythic', shortName: 'M', kills: 2 }],
  bosses: [
    { id: 1853, slug: 'nythendra', name: 'Nythendra' },
    { id: 1873, slug: 'ilgynoth', name: "Il'gynoth, The Heart of Corruption" }
  ],
  specs: [
    { id: 63, class: 8, name: 'Fire', role: 'dps' },
    { id: 65, class: 2, name: 'Holy', role: 'healer' }
  ],
  guilds: [['Miracle', 'Evermoon', 1, 1]],
  logs: [
    ['Tauri', 10, 0, 16, 1_000, 100_000, 0, 1, 0, 0, 20],
    ['Tauri', 11, 1, 16, 2_000, 120_000, 0, 1, 0, 0, 20]
  ],
  clears: [['Tauri', 16, 'Evermoon', [10, 1]]],
  top: [],
  items: []
};

const damageDealers: RaidMemberEntry[] = [
  [0, 63, 870, 120_000_000, 0, 0, 0, 1_000_000, 0, 0, '', [], 54],
  [1, 63, 868, 110_000_000, 0, 0, 0, 1_000_000, 0, 0]
];

const withHealer: RaidMemberEntry[] = [
  [0, 63, 870, 120_000_000, 0, 0, 0, 1_000_000, 3, 0],
  [1, 63, 868, 110_000_000, 0, 0, 0, 1_000_000, 1, 0],
  [2, 65, 872, 3_000_000, 90_000_000, 30_000_000, 80_000_000, 1_000_000, 0, 12]
];

const bossFile = (members: RaidMemberEntry[]): RaidBossFile => ({
  version: 1,
  boss: 'ilgynoth',
  difficulty: 'mythic',
  guilds: [['Miracle', 'Evermoon', 1, 1]],
  players: [
    ['Kael', 'Tauri', 8, 1, 0, 'Miracle'],
    ['Jaina', 'Tauri', 8, 1, 0, 'Miracle'],
    ['Light', 'Evermoon', 2, 10, 1, 'Miracle']
  ],
  logs: [['Tauri', 11, 2_000, 120_000, 0, 1, 0, 0, 0, members, []]]
});

class FakeDataFiles {
  constructor(private readonly members: RaidMemberEntry[]) {}

  fetchJson<T>(path: string): Observable<T> {
    const files: Record<string, unknown> = {
      'raid-log-data/index.json': index,
      'raid-log-data/ilgynoth-mythic.json': bossFile(this.members),
      'raid-log-data/talents.json': { version: 1, specs: [] },
      'raid-log-data/talent-tooltips.json': { version: 1, spells: [] },
      'assets/data/raid-genders.json': { v: 1, female: {}, male: {} }
    };
    return of(files[path] as T);
  }

  refresh(): void {}
}

async function openLog(members = damageDealers): Promise<{ element: HTMLElement; choose: (tab: string) => void }> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'raid-logs/log/:realm/:id', component: RaidLogPageComponent }]),
      { provide: DataFileService, useValue: new FakeDataFiles(members) }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/raid-logs/log/tauri/11', RaidLogPageComponent);
  harness.detectChanges();
  const element = harness.routeNativeElement as HTMLElement;
  return {
    element,
    choose: tab => {
      [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(button => button.textContent?.trim() === tab)?.click();
      harness.detectChanges();
    }
  };
}

const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim();

const headersOf = (root: ParentNode) => [...root.querySelectorAll('thead th')].map(text);

const playerRows = (element: HTMLElement) => [...element.querySelectorAll('[aria-labelledby="members-title"] tbody tr:not(.phone-detail-row)')];

const countTables = (element: HTMLElement) => [...element.querySelectorAll('[aria-labelledby="counts-title"] table')].map(table => ({
  headers: headersOf(table),
  rows: [...table.querySelectorAll('tbody tr')].map(row => [...row.querySelectorAll('td')].map(text))
}));

describe('RaidLogPageComponent players', () => {
  it('shows the artifact traits each character killed with, and a dash where the kill has none', async () => {
    const { element } = await openLog();
    const headers = headersOf(element);
    const rows = playerRows(element);

    expect(headers).toEqual(['#', 'Character', 'Damage done', 'Per second', 'Item level', 'Traits', 'Talents', 'Trinkets']);
    expect(rows.map(row => row.querySelectorAll('td')[headers.indexOf('Traits')]?.textContent?.trim())).toEqual(['54', '–']);
  });

  it('adds the overhealing of each character to the healing, with a dash for one who never healed', async () => {
    const { element, choose } = await openLog(withHealer);
    choose('Healing');
    const headers = headersOf(element.querySelector('[aria-labelledby="members-title"]')!);
    const overhealing = playerRows(element).map(row => text(row.querySelectorAll('td')[headers.indexOf('Overhealing')]));

    expect(headers).toEqual(['#', 'Character', 'Healing and absorbs', 'Per second', 'Overhealing', 'Item level', 'Traits', 'Talents', 'Trinkets']);
    expect(overhealing).toEqual(['40%', '–', '–']);
  });

  it('writes the share of the raid beside each amount', async () => {
    const { element } = await openLog(withHealer);

    expect(playerRows(element).map(row => text(row.querySelector('.bar-label')))).toEqual(['120.0M 51.5%', '110.0M 47.2%', '3.0M 1.3%']);
  });

  it('writes the overhealing under the healing per second on phones', async () => {
    const { element, choose } = await openLog(withHealer);
    choose('Healing');

    expect(playerRows(element).map(row => text(row.querySelector('.cell-note.phone-only')))).toEqual(['40% overheal', undefined, undefined]);
  });

  it('spans the phone detail row over every column of the shown metric', async () => {
    const { element, choose } = await openLog(withHealer);
    const span = () => Number(element.querySelector('.phone-detail-row .loadout')?.getAttribute('colspan')) + 1;
    const columns = () => headersOf(element.querySelector('[aria-labelledby="members-title"]')!).length;

    expect(span()).toBe(columns());
    choose('Healing');
    expect(span()).toBe(columns());
  });
});

describe('RaidLogPageComponent interrupts and dispels', () => {
  it('lists who interrupted and who dispelled, with the totals of the raid', async () => {
    const { element } = await openLog(withHealer);

    expect(text(element.querySelector('#counts-title'))).toBe('Interrupts and dispels');
    expect(text(element.querySelector('[aria-labelledby="counts-title"] .section-header p'))).toBe('4 interrupts · 12 dispels');
    expect(countTables(element)).toEqual([
      { headers: ['Character', 'Interrupts'], rows: [['Kael', '3'], ['Jaina', '1']] },
      { headers: ['Character', 'Dispels'], rows: [['Light', '12']] }
    ]);
  });

  it('names only what the raid did', async () => {
    const { element } = await openLog([withHealer[2]]);

    expect(text(element.querySelector('#counts-title'))).toBe('Dispels');
    expect(countTables(element).map(table => table.headers[1])).toEqual(['Dispels']);
  });

  it('leaves the section out when nobody interrupted or dispelled', async () => {
    const { element } = await openLog();

    expect(playerRows(element)).toHaveLength(2);
    expect(element.querySelector('#counts-title')).toBeNull();
  });
});

describe('RaidLogPageComponent full clear', () => {
  it('opens the exact full run and keeps the full-clear leaderboard as a separate link', async () => {
    const { element } = await openLog();

    expect(element.querySelector('.clear-chip')?.textContent).toContain('View full run');
    expect(element.querySelector('.clear-chip')?.getAttribute('href')).toBe('/raid-logs/run/tauri/11');
    expect(element.querySelector('.clear-leaderboard-link')?.getAttribute('href'))
      .toBe('/raid-logs/clears?difficulty=mythic');
  });
});
