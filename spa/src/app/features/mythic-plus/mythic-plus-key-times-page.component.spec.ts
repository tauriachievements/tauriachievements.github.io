import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MythicPlusDungeonFile, MythicPlusIndex, MythicPlusRunEntry } from './mythic-plus';
import { FASTEST_KEYS, SLOWEST_KEYS } from './mythic-plus-key-lists';
import { MythicPlusKeyTimesPageComponent } from './mythic-plus-key-times-page.component';
import { DataFileService } from '../../core/data-file.service';

const index: MythicPlusIndex = {
  version: 1,
  tables: 'aaaaaaaaaaaa',
  season: { id: 'legion-s1', name: 'Legion Season 1', raid: 'Emerald Nightmare', startDate: '2026-09-16' },
  dungeons: [
    { id: 'nl', challengeId: 206, shortName: 'NL', name: "Neltharion's Lair", timerSeconds: 1980, icon: 'nl.png', runCount: 3, bestScore: 190 },
    { id: 'mos', challengeId: 208, shortName: 'MOS', name: 'Maw of Souls', timerSeconds: 1440, icon: 'mos.png', runCount: 3, bestScore: 180 }
  ],
  affixes: [{ id: 10, name: 'Fortified', level: 10, icon: 'fortified.png', description: '' }, { id: 7, name: 'Bolstering', level: 4, icon: 'bolstering.png', description: '' }],
  specs: [{ class: 10, name: 'Windwalker', role: 'dps' }, { class: 6, name: 'Blood', role: 'tank' }, { class: 5, name: 'Holy', role: 'healer' }],
  players: [['Progtrix', 'Evermoon', '', 10, 10, 1], ['Tank', 'Tauri', '', 6, 1, 0], ['Healer', 'WoD', '', 5, 1, 0]]
};

const completedAt = Date.parse('2026-10-05T12:00:00Z') / 1000;
const runs: Record<string, MythicPlusRunEntry[]> = {
  nl: [
    [17, 1500000, completedAt, 170, [], [[0, 0]]],
    [17, 1400000, completedAt, 171, [], [[0, 0], [1, 1]]],
    [22, 1000000, completedAt, 220, [], [[0, 0]], 'Too fast']
  ],
  mos: [
    [18, 1500000, completedAt, 175, [10, 7], [[0, 0], [1, 1], [2, 2]]],
    [17, 720000, completedAt, 176, [], [[1, 1]]]
  ]
};

class FakeDataFiles {
  constructor(private failing = false) {}

  getJson<T>(): Observable<T> {
    if (this.failing) {
      this.failing = false;
      return throwError(() => new Error('offline'));
    }
    return of(index as T);
  }

  fetchJson<T>(path: string): Observable<T> {
    const dungeon = path.replace(/^.*\//, '').replace('.json', '');
    const file: MythicPlusDungeonFile = { version: 1, dungeon, tables: index.tables, runs: runs[dungeon] };
    return of(file as T);
  }

  refresh(): void {}
}

async function open(url: string, dataFiles = new FakeDataFiles()) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'mythic-plus/fastest', component: MythicPlusKeyTimesPageComponent, data: { list: FASTEST_KEYS } },
        { path: 'mythic-plus/slowest', component: MythicPlusKeyTimesPageComponent, data: { list: SLOWEST_KEYS } }
      ]),
      { provide: DataFileService, useValue: dataFiles }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, MythicPlusKeyTimesPageComponent);
  harness.detectChanges();
  return { harness, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
}

const texts = (element: ParentNode, selector: string) =>
  [...element.querySelectorAll(selector)].map(node => node.textContent?.replace(/\s+/g, ' ').trim());

const trigger = (element: HTMLElement) => element.querySelector<HTMLButtonElement>('#keyTimesLevelTrigger')!;

describe('MythicPlusKeyTimesPageComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-08T13:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('lists every level from the highest key down, each with all the dungeons', async () => {
    const { element } = await open('/mythic-plus/fastest');

    expect(texts(element, 'h2')).toEqual(['+18', '+17']);
    const [highest, next] = element.querySelectorAll('.level-section');
    expect(texts(highest, '.clear-dungeon')).toEqual(['Maw of Souls', "Neltharion's Lair"]);
    expect(texts(highest, '.clear-empty')).toEqual(['Nobody has finished it yet']);
    expect(texts(next, '.clear-dungeon')).toEqual(["Neltharion's Lair", 'Maw of Souls']);
  });

  it('draws the fastest clear on a timer bar, marked when it ran over', async () => {
    const { element } = await open('/mythic-plus/fastest');
    const fills = [...element.querySelectorAll<HTMLElement>('.timer-fill')];

    expect([...element.querySelectorAll('.clear-time')].map(time => texts(time, ':scope > *'))).toEqual([
      ['25:00', 'of 24:00', '+1:00'], ['23:20', 'of 33:00', '-9:40'], ['12:00', 'of 24:00', '-12:00']
    ]);
    expect(fills.map(fill => fill.classList.contains('over'))).toEqual([true, false, false]);
    expect(fills[2].style.width).toBe('50%');
  });

  it('lists the slowest clears on the slowest page', async () => {
    const { harness, element, location } = await open('/mythic-plus/slowest');

    expect(texts(element, 'h1')[0]).toContain('Slowest Mythic+ keys');
    expect([...element.querySelectorAll('.clear-time')].map(time => texts(time, ':scope > *'))).toEqual([
      ['25:00', 'of 24:00', '+1:00'], ['25:00', 'of 33:00', '-8:00'], ['12:00', 'of 24:00', '-12:00']
    ]);

    trigger(element).click();
    harness.detectChanges();
    element.querySelectorAll<HTMLButtonElement>('.dropdown-option')[2].click();
    harness.detectChanges();
    expect(location.path()).toBe('/mythic-plus/slowest?level=17');
  });

  it('shows the affixes, tank, healer, DPS, score and age of a clear under their headers', async () => {
    const { element } = await open('/mythic-plus/fastest?level=18');
    const row = element.querySelector('.clear')!;
    const links = (column: string) => [...row.querySelectorAll(`${column} a`)].map(link => link.getAttribute('href'));

    expect(texts(element, 'thead th')).toEqual(['Dungeon', 'Timer', 'Affixes', 'Tank', 'Healer', 'DPS', 'Score', 'Completed']);
    expect([...row.querySelectorAll<HTMLImageElement>('.col-affixes img')].map(image => image.alt)).toEqual(['Bolstering', 'Fortified']);
    expect(links('.col-tank')).toEqual(['/tank-tauri/mythic-plus']);
    expect(links('.col-healer')).toEqual(['/healer-wod/mythic-plus']);
    expect(links('.col-dps')).toEqual(['/progtrix-evermoon/mythic-plus']);
    expect(texts(row, '.col-score')).toEqual(['87.5']);
    expect(texts(row, '.col-completed')).toEqual(['3 d ago']);
  });

  it('shows the same on cards where the table does not fit', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const { element } = await open('/mythic-plus/fastest?level=18');
    const card = element.querySelector('.clear')!;

    expect(element.querySelector('table')).toBeNull();
    expect(texts(card, '.clear-dungeon')).toEqual(['Maw of Souls']);
    expect(texts(card, '.card-score')).toEqual(['Score 87.5']);
    expect(texts(card, '.card-completed')).toEqual(['3 d ago']);
    expect(card.querySelectorAll('.card-affixes img')).toHaveLength(2);
    expect([...card.querySelectorAll('.card-role')].map(role => role.querySelector('.visually-hidden')?.textContent?.trim()))
      .toEqual(['Tank', 'Healer', 'DPS']);
    expect([...card.querySelectorAll('.card-role a')].map(link => link.getAttribute('href')))
      .toEqual(['/tank-tauri/mythic-plus', '/healer-wod/mythic-plus', '/progtrix-evermoon/mythic-plus']);
  });

  it('shows only the picked level and keeps it in the URL', async () => {
    const { harness, element, location } = await open('/mythic-plus/fastest');

    trigger(element).click();
    harness.detectChanges();
    const options = [...element.querySelectorAll<HTMLButtonElement>('.dropdown-option')];
    expect(options.map(option => option.textContent?.trim())).toEqual(['All key levels', '+18', '+17']);

    options[2].click();
    harness.detectChanges();
    expect(texts(element, 'h2')).toEqual(['+17']);
    expect(location.path()).toBe('/mythic-plus/fastest?level=17');
  });

  it('opens on the level in the URL, and on every level when nobody has done that one', async () => {
    const { harness, element } = await open('/mythic-plus/fastest?level=17');
    expect(texts(element, 'h2')).toEqual(['+17']);

    await harness.navigateByUrl('/mythic-plus/fastest?level=30');
    harness.detectChanges();
    expect(texts(element, 'h2')).toEqual(['+18', '+17']);
  });

  it('offers a retry when the runs do not load', async () => {
    const { harness, element } = await open('/mythic-plus/fastest', new FakeDataFiles(true));
    expect(element.textContent).toContain('The Mythic+ runs could not be loaded.');

    element.querySelector<HTMLButtonElement>('app-load-state button')!.click();
    harness.detectChanges();
    expect(texts(element, 'h2')).toEqual(['+18', '+17']);
  });
});
