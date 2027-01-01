import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MythicPlusDungeonFile,
  MythicPlusIndex,
  MythicPlusRunEntry,
  MythicPlusScoreEntry,
  NEWER_DATA_MESSAGE
} from './mythic-plus';
import { MythicPlusProfilePageComponent } from './mythic-plus-profile-page.component';
import { DataFileService } from '../../core/data-file.service';
import { characterMatcher } from '../../core/page-links';

const unix = (iso: string) => Date.parse(iso) / 1000;

const index: MythicPlusIndex = {
  version: 1,
  tables: 'aaaaaaaaaaaa',
  season: { id: 'legion-s1', name: 'Legion Season 1', raid: 'Emerald Nightmare', startDate: '2026-09-16' },
  dungeons: [
    { id: 'nl', challengeId: 206, shortName: 'NL', name: "Neltharion's Lair", timerSeconds: 1980, icon: 'nl.png', runCount: 2, bestScore: 150 },
    { id: 'dht', challengeId: 198, shortName: 'DHT', name: 'Darkheart Thicket', timerSeconds: 1800, icon: 'dht.png', runCount: 2, bestScore: 140 },
    { id: 'cos', challengeId: 210, shortName: 'COS', name: 'Court of Stars', timerSeconds: 1800, icon: 'cos.png', runCount: 0, bestScore: 0 }
  ],
  affixes: [],
  specs: [
    { class: 10, name: 'Windwalker', role: 'dps' },
    { class: 6, name: 'Blood', role: 'tank' },
    { class: 5, name: 'Holy', role: 'healer' },
    { class: 8, name: 'Fire', role: 'dps' },
    { class: 10, name: 'Mistweaver', role: 'healer' }
  ],
  players: [
    ['Progtrix', 'Evermoon', 'The Echoes', 10, 10, 1],
    ['Tank', 'Evermoon', '', 6, 1, 0],
    ['Healer', 'Tauri', '', 5, 1, 0],
    ['Lili', 'Evermoon', '', 8, 1, 1],
    ['LILI', 'Evermoon', '', 8, 1, 1],
    ['Progtrix', 'WoD', '', 10, 10, 1]
  ]
};

const runs: Record<string, MythicPlusRunEntry[]> = {
  nl: [
    [15, 1500000, unix('2026-09-17T18:00:00Z'), 150, [], [[1, 1], [2, 2], [0, 0]]],
    [12, 2100000, unix('2026-09-18T18:00:00Z'), 120, [], [[0, 4], [3, 3]]]
  ],
  dht: [
    [14, 1600000, unix('2026-09-19T18:00:00Z'), 140, [], [[1, 1], [0, 0]]],
    [10, 1500000, unix('2026-09-20T18:00:00Z'), 110, [], [[4, 3], [5, 0]]]
  ],
  cos: []
};

const thirtyRuns: Record<string, MythicPlusRunEntry[]> = {
  nl: Array.from({ length: 30 }, (_, hour): MythicPlusRunEntry =>
    [2 + hour, 1500000, unix('2026-09-17T18:00:00Z') + hour * 3600, 110, [], [[0, hour ? 0 : 4], [1, 1]]]),
  dht: [],
  cos: []
};

const affixIndex: MythicPlusIndex = {
  ...index,
  affixes: [
    { id: 5, name: 'Teeming', level: 4, icon: 'teeming.png', description: '' },
    { id: 8, name: 'Sanguine', level: 4, icon: 'sanguine.png', description: '' },
    { id: 3, name: 'Volcanic', level: 7, icon: 'volcanic.png', description: '' },
    { id: 2, name: 'Skittish', level: 7, icon: 'skittish.png', description: '' },
    { id: 9, name: 'Tyrannical', level: 10, icon: 'tyrannical.png', description: '' },
    { id: 10, name: 'Fortified', level: 10, icon: 'fortified.png', description: '' }
  ]
};

const affixRuns: Record<string, MythicPlusRunEntry[]> = {
  nl: [
    [15, 1500000, unix('2026-09-21T18:00:00Z'), 150, [8, 3, 10], [[0, 0], [1, 1]]],
    [12, 1500000, unix('2026-09-20T18:00:00Z'), 120, [8, 3, 9], [[0, 4], [1, 1]]],
    [11, 1500000, unix('2026-09-19T18:00:00Z'), 110, [5, 3, 10], [[0, 0], [1, 1]], 'Finished too fast'],
    [6, 1500000, unix('2026-09-18T18:00:00Z'), 60, [8], [[0, 0], [1, 1]]]
  ],
  dht: [
    [8, 1500000, unix('2026-09-17T18:00:00Z'), 80, [8, 3], [[0, 0], [1, 1]]],
    [2, 1500000, unix('2026-09-16T18:00:00Z'), 20, [], [[0, 0], [1, 1]]]
  ],
  cos: [[10, 1500000, unix('2026-09-15T18:00:00Z'), 100, [5, 2, 10], [[2, 2], [3, 3]]]]
};

const keyLevelsFrom = (highest: number, lowest: number) =>
  Array.from({ length: highest - lowest + 1 }, (_, offset) => highest - offset);

const fileFor =(path: string, tables = index.tables, servedRuns = runs): MythicPlusDungeonFile => {
  const dungeon = path.replace(/^.*\//, '').replace('.json', '');
  return { version: 1, dungeon, tables, runs: servedRuns[dungeon] };
};

class FakeDataFiles {
  refreshes = 0;
  constructor(
    private staleTables?: string,
    private readonly staysStale = false,
    private readonly servedIndex = index,
    private readonly servedRuns = runs
  ) {}

  getJson<T>(): Observable<T> {
    return of(this.servedIndex as T);
  }

  fetchJson<T>(path: string): Observable<T> {
    return of(fileFor(path, this.staleTables ?? this.servedIndex.tables, this.servedRuns) as T);
  }

  refresh(): void {
    this.refreshes++;
    if (!this.staysStale) {
      this.staleTables = undefined;
    }
  }
}

async function open(url: string, dataFiles = new FakeDataFiles()) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ matcher: characterMatcher('mythic-plus'), component: MythicPlusProfilePageComponent }]),
      { provide: DataFileService, useValue: dataFiles }
    ]
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl(url, MythicPlusProfilePageComponent);
  harness.detectChanges();
  return { harness, page, element: harness.routeNativeElement as HTMLElement };
}

const dungeonRankCells = (element: HTMLElement) =>
  [...element.querySelectorAll('.bests .dungeon-rank')].map(cell => [cell.textContent?.trim(), cell.getAttribute('title')]);

const fortifiedScores = (page: MythicPlusProfilePageComponent) =>
  page.dungeonBests().map(best => best.weeks.find(entry => entry.week === 'fortified')?.run?.score);

const sortHeadings = (element: HTMLElement) =>
  [...element.querySelectorAll<HTMLButtonElement>('.runs-table th button')];

function sortBy(harness: RouterTestingHarness, element: HTMLElement, column: string): void {
  sortHeadings(element).find(button => button.textContent?.trim().startsWith(column))?.click();
  harness.detectChanges();
}

const searchBox = (element: HTMLElement) =>
  element.querySelector('app-mythic-plus-character-search input') as HTMLInputElement;

const suggestions = (element: HTMLElement) =>
  [...element.querySelectorAll('app-mythic-plus-character-search .suggestion-name')].map(name => name.textContent);

function typeInSearch(harness: RouterTestingHarness, element: HTMLElement, text: string): void {
  const input = searchBox(element);
  input.value = text;
  input.dispatchEvent(new Event('input'));
  harness.detectChanges();
}

async function pressInSearch(harness: RouterTestingHarness, element: HTMLElement, key: string): Promise<void> {
  searchBox(element).dispatchEvent(new KeyboardEvent('keydown', { key }));
  await harness.fixture.whenStable();
  harness.detectChanges();
}

describe('MythicPlusProfilePageComponent', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: media.includes('prefers-reduced-motion: reduce'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows no profile tabs', async () => {
    const { element } = await open('/progtrix-evermoon/mythic-plus');

    expect(element.querySelector('app-character-tabs')).toBeNull();
  });

  it('shows the character the URL names: score, ranks, bests, teammates and runs', async () => {
    const { page, element } = await open('/progtrix-evermoon/mythic-plus');

    expect(page.player()?.key).toBe('Progtrix|Evermoon');
    expect(element.querySelector('h1')?.textContent).toBe('Progtrix');
    expect(element.querySelector('.profile-crest img')?.getAttribute('src')).toBe('assets/class-crests/10.webp');
    expect(element.querySelector('.profile-score-value')?.textContent).toBe('145');
    expect([...element.querySelectorAll('.spec-pill')]
      .map(pill => [...pill.querySelectorAll(':scope > span:not(.spec-icon)')].map(span => span.textContent?.trim())))
      .toEqual([['All', '3 runs'], ['Windwalker', '2 runs'], ['Mistweaver', '1 run']]);
    expect([...element.querySelectorAll('.spec-pill')].map(pill => pill.getAttribute('aria-pressed')))
      .toEqual(['true', 'false', 'false']);

    expect(page.ranks().map(tile => [tile.scope, tile.rank, tile.total])).toEqual([
      ['Overall', 1, 6], ['Realm', 1, 4], ['Guild', 1, 1], ['Class', 1, 2], ['Spec', 1, 2], ['Role', 1, 4]
    ]);
    expect(page.ranks()[1].queryParams).toEqual({ view: 'players', realm: 'evermoon', character: 'Progtrix-Evermoon', page: undefined });

    expect(fortifiedScores(page)).toEqual([150, 140, undefined]);
    expect(dungeonRankCells(element)).toEqual([
      ['#1', "Rank 1 of 2 Neltharion's Lair runs this season"],
      ['#1', 'Rank 1 of 2 Darkheart Thicket runs this season']
    ]);
    expect(element.textContent).toContain('Not played');
    expect(page.teammates().map(mate => [mate.member.name, mate.runs])).toEqual([['Tank', 2], ['Healer', 1], ['Lili', 1]]);
    expect(page.historyRows().map(row => row.completedAt.slice(0, 10))).toEqual(['2026-09-19', '2026-09-18', '2026-09-17']);
    expect(page.timeline().at(-1)?.score).toBe(145);
  });

  it('shows in the run history the points each run adds, half its run score', async () => {
    const { page, element } = await open('/progtrix-evermoon/mythic-plus');
    const cells = [...element.querySelectorAll('.runs-table td.col-score, .run-card .card-score')];

    expect(cells.map(cell => cell.textContent?.replace('Score', '').trim()))
      .toEqual(page.historyRows().map(row => String(row.score / 2)));
    expect(cells[0].getAttribute('title')).toBe(`Run score ${page.historyRows()[0].score}`);
  });

  it('shows the best Fortified and Tyrannical key of each dungeon and the points each adds', async () => {
    const bothWeeks: Record<string, MythicPlusRunEntry[]> = {
      nl: [
        [16, 1700000, unix('2026-09-24T18:00:00Z'), 155, [7, 1, 9], [[0, 0]]],
        [15, 1500000, unix('2026-09-17T18:00:00Z'), 150, [8, 3, 10], [[0, 0]]]
      ],
      dht: [[14, 1600000, unix('2026-09-19T18:00:00Z'), 140.3, [], [[0, 0]]]],
      cos: []
    };
    const { page, element } = await open('/progtrix-evermoon/mythic-plus', new FakeDataFiles(undefined, false, index, bothWeeks));

    expect(element.querySelector('.profile-score-value')?.textContent).toBe('222.7');
    expect(page.dungeonBests().map(best => [
      best.dungeon.id, best.points, ...best.weeks.map(entry => [entry.label, entry.run?.keyLevel, entry.points])
    ])).toEqual([
      ['nl', 152.5, ['Fortified', 15, 75], ['Tyrannical', 16, 77.5]],
      ['dht', 70.2, ['Fortified', 14, 70.2], ['Tyrannical', undefined, 0]],
      ['cos', 0, ['Fortified', undefined, 0], ['Tyrannical', undefined, 0]]
    ]);
    expect([...element.querySelectorAll('.bests thead th')].map(cell => cell.textContent?.trim()))
      .toEqual(['Dungeon', 'Fortified', 'Tyrannical', 'Points']);
    const firstRow = element.querySelector('.bests tbody tr');
    expect([...firstRow?.querySelectorAll('.level-value') ?? []].map(level => level.textContent?.trim())).toEqual(['+15', '+16']);
    expect([...firstRow?.querySelectorAll('.week-points') ?? []].map(points => points.textContent?.trim())).toEqual(['75', '77.5']);
    expect(firstRow?.querySelector('.dungeon-points')?.textContent?.trim()).toBe('152.5');
    expect(element.querySelectorAll('.bests tbody tr:nth-child(2) .week-key')).toHaveLength(1);
    expect([...element.querySelectorAll('.bests thead th')].map(cell => cell.getAttribute('colspan'))).toEqual([null, '4', '4', null]);
    expect(firstRow?.querySelectorAll('td')).toHaveLength(9);
    expect([...element.querySelectorAll('.bests tbody tr:nth-child(2) td')].map(cell => cell.getAttribute('colspan')))
      .toEqual([null, null, null, null, '4', null]);
  });

  it('lays the best runs across the page and the frequent teammates, then the score line without dots, beside each other', async () => {
    const { page, element } = await open('/progtrix-evermoon/mythic-plus');

    expect(element.querySelector('.pair section[aria-labelledby="bests-title"]')).toBeNull();
    expect([...element.querySelectorAll('.pair > section')].map(section => section.getAttribute('aria-labelledby')))
      .toEqual(['teammates-title', 'timeline-title']);

    const chart = element.querySelector('section[aria-labelledby="timeline-title"] .score-chart');
    expect(chart?.getAttribute('role')).toBe('img');
    expect(chart?.getAttribute('aria-label')).toBe(page.chart()?.ariaLabel);
    expect(chart?.querySelector('svg polyline')?.getAttribute('points')).toBe(page.chart()?.line);
    expect(chart?.querySelectorAll('.dot, .column, .tooltip')).toHaveLength(0);
  });

  it("names the season beside the score by the site's name, not the exported one", async () => {
    const { element } = await open('/progtrix-evermoon/mythic-plus');

    expect(element.querySelector('.profile-score-label')?.textContent?.replace(/\s+/g, ' ').trim())
      .toBe('Mythic+ score · Season 1 - Patch 7.0.3');
  });

  it('lists an invalid run in the history, tagged with its reason, without counting it anywhere else', async () => {
    const reason = 'Court of Stars +17 or higher, before the 9 November fixes';
    const withInvalid = { ...runs, cos: [[20, 1500000, unix('2026-09-21T18:00:00Z'), 200, [], [[1, 1], [0, 0]], reason] as MythicPlusRunEntry] };
    const { page, harness, element } = await open('/progtrix-evermoon/mythic-plus', new FakeDataFiles(undefined, false, index, withInvalid));

    expect(element.querySelector('.profile-score-value')?.textContent).toBe('145');
    expect(fortifiedScores(page)).toEqual([150, 140, undefined]);
    expect(page.specs().map(spec => [spec.spec, spec.runs])).toEqual([['Windwalker', 2], ['Mistweaver', 1]]);
    expect(page.teammates().map(mate => [mate.member.name, mate.runs])).toEqual([['Tank', 2], ['Healer', 1], ['Lili', 1]]);
    expect(page.historyRows().map(row => [row.completedAt.slice(0, 10), row.invalid])).toEqual([
      ['2026-09-21', reason], ['2026-09-19', undefined], ['2026-09-18', undefined], ['2026-09-17', undefined]
    ]);

    const tag = element.querySelector('.run-row .invalid-tag');
    expect([tag?.textContent?.trim(), tag?.getAttribute('title')]).toEqual(['Invalid', reason]);

    page.toggleRun(page.historyRows()[0].id);
    harness.detectChanges();
    expect(element.querySelector('.details-row .run-invalid')?.textContent).toContain(reason);

    sortBy(harness, element, 'Rank');
    expect(page.historyRows().map(row => row.invalid)).toEqual([undefined, undefined, undefined, reason]);
  });

  it('links the guild in the header and ranks the character in it, linking to the guild ladder', async () => {
    const { element } = await open('/progtrix-evermoon/mythic-plus');

    expect(element.querySelector('.profile-meta a.guild-link')?.getAttribute('href')).toBe('/mythic-plus/guild/evermoon/The%20Echoes');
    const tile = [...element.querySelectorAll('.rank-tile')].find(link => link.querySelector('.rank-scope')?.textContent === 'Guild');
    expect(tile?.querySelector('.rank-label')?.textContent?.trim()).toBe('The Echoes');
    expect(tile?.getAttribute('href')).toBe('/mythic-plus/guild/evermoon/The%20Echoes?character=Progtrix-Evermoon');
    expect(element.querySelectorAll('.rank-tile')).toHaveLength(6);
  });

  it('has no guild link or Guild tile for a character without a guild', async () => {
    const { page, element } = await open('/tank-evermoon/mythic-plus');

    expect(element.querySelector('.guild-link')).toBeNull();
    expect(page.ranks().map(tile => tile.scope)).toEqual(['Overall', 'Realm', 'Class', 'Spec', 'Role']);
  });

  it('shows each frequent teammate with their race, and their guild linked to its ladder', async () => {
    const { element } = await open('/tank-evermoon/mythic-plus');
    const mates = [...element.querySelectorAll('.teammate')];

    expect(mates.map(mate => mate.querySelector('a.teammate-name')?.getAttribute('href')))
      .toEqual(['/progtrix-evermoon/mythic-plus', '/healer-tauri/mythic-plus']);
    expect(mates.map(mate => mate.querySelector('img.teammate-race')?.getAttribute('alt'))).toEqual(['Blood Elf', 'Human']);
    expect(mates.map(mate => mate.querySelector('img.teammate-race')?.getAttribute('src')))
      .toEqual(['assets/race-icons/10-1.webp', 'assets/race-icons/1-0.webp']);
    expect(mates.map(mate => mate.querySelector('a.teammate-guild')?.textContent?.trim())).toEqual(['<The Echoes>', undefined]);
    expect(mates[0].querySelector('a.teammate-guild')?.getAttribute('href')).toBe('/mythic-plus/guild/evermoon/The%20Echoes');
  });

  it('opens a frequent teammate from anywhere on their row', async () => {
    const { harness, page, element } = await open('/tank-evermoon/mythic-plus');

    element.querySelector<HTMLElement>('.teammate .teammate-meta')?.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Location).path()).toBe('/progtrix-evermoon/mythic-plus');
    expect(page.player()?.key).toBe('Progtrix|Evermoon');
  });

  it('shows score gain and overall rank movement from the previous scan', async () => {
    const scores: MythicPlusScoreEntry[] = index.players.map(() => [0, 0]);
    scores[0] = [290, 3000000, 12.3, 0];
    const gone = index.players.length;
    const changedIndex: MythicPlusIndex = {
      ...index,
      previousGeneratedAt: '2026-10-07T12:00:00Z',
      players: [...index.players, ...[1, 2, 3, 4].map((n): MythicPlusIndex['players'][number] => [`Gone${n}`, 'Tauri', '', 1, 1, 0])],
      scores: [...scores, [], [], [], []],
      departed: [[gone, 280, 3000000], [gone + 1, 281, 3000000], [gone + 2, 282, 3000000], [gone + 3, 283, 3000000]]
    };
    const { page, harness, element } = await open(
      '/progtrix-evermoon/mythic-plus',
      new FakeDataFiles(undefined, false, changedIndex)
    );

    expect(page.scanChange()).toEqual({ score: 12.3, rank: 4, isNew: false });
    expect(element.querySelector('.profile-score-value')?.classList).toContain('score-gained');
    expect(element.querySelector('.scan-score-tooltip')?.textContent).toBe('+12.3 score since the last scan');
    expect(element.querySelectorAll('.profile-rank-change')).toHaveLength(1);
    expect(element.querySelector('.profile-rank-change')?.textContent?.trim()).toBe('▲ 4');

    page.selectSpec('Mistweaver');
    harness.detectChanges();
    expect(element.querySelector('.profile-score-value')?.classList).not.toContain('score-gained');
    expect(element.querySelector('.scan-score-tooltip')).toBeNull();
    expect(element.querySelectorAll('.profile-rank-change')).toHaveLength(1);
  });

  it('lists the specs by runs played, most first, even when the best run was in another spec', async () => {
    const mostlyHealing: Record<string, MythicPlusRunEntry[]> = {
      nl: [[15, 1500000, unix('2026-09-17T18:00:00Z'), 150, [], [[0, 0]]]],
      dht: [
        [10, 1500000, unix('2026-09-19T18:00:00Z'), 100, [], [[0, 4]]],
        [11, 1500000, unix('2026-09-20T18:00:00Z'), 105, [], [[0, 4]]]
      ],
      cos: []
    };
    const { element } = await open('/progtrix-evermoon/mythic-plus', new FakeDataFiles(undefined, false, index, mostlyHealing));

    expect([...element.querySelectorAll('.spec-pill')]
      .map(pill => [...pill.querySelectorAll(':scope > span:not(.spec-icon)')].map(span => span.textContent?.trim())))
      .toEqual([['All', '3 runs'], ['Mistweaver', '2 runs'], ['Windwalker', '1 run']]);
  });

  it('shows the profile in one spec when its pill is clicked, and in every spec again', async () => {
    const { page, harness, element } = await open('/progtrix-evermoon/mythic-plus');
    const location = TestBed.inject(Location);
    const pills = () => [...element.querySelectorAll<HTMLButtonElement>('button.spec-pill')];
    const click = (pill: number) => {
      pills()[pill].click();
      harness.detectChanges();
    };

    click(2);
    expect(page.selectedSpec()).toBe('Mistweaver');
    expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?spec=Mistweaver');
    expect(pills().map(pill => pill.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    expect(element.querySelector('.profile-score-value')?.textContent).toBe('60');
    expect(element.querySelector('.profile-score-label')?.textContent?.trim()).toMatch(/^Mistweaver score/);
    expect(page.summary().map(item => item.value)).toEqual(['1', '0%', '–']);
    expect(page.ranks().map(tile => [tile.scope, tile.label, tile.rank, tile.total])).toEqual([
      ['Overall', 'All realms', 1, 6], ['Realm', 'Evermoon', 1, 4], ['Guild', 'The Echoes', 1, 1], ['Class', 'Monk', 1, 2],
      ['Spec', 'Mistweaver Monk', 1, 1], ['Role', 'Healer', 2, 2]
    ]);
    expect(page.ranks()[4].queryParams).toEqual({
      view: 'players', class: 10, spec: 'Mistweaver', character: 'Progtrix-Evermoon', page: undefined
    });
    expect(fortifiedScores(page)).toEqual([120, undefined, undefined]);
    expect(dungeonRankCells(element)).toEqual([['#2', "Rank 2 of 2 Neltharion's Lair runs this season"]]);
    expect(element.textContent).toContain('Not played as Mistweaver');
    expect(page.teammates().map(mate => mate.member.name)).toEqual(['Lili']);
    expect(page.historyRows().map(row => row.completedAt.slice(0, 10))).toEqual(['2026-09-18']);
    expect(page.timeline().at(-1)?.score).toBe(60);

    click(2);
    expect(page.selectedSpec()).toBeUndefined();
    expect(location.path()).toBe('/progtrix-evermoon/mythic-plus');
    expect(element.querySelector('.profile-score-value')?.textContent).toBe('145');
    expect(page.historyRows()).toHaveLength(3);

    click(1);
    expect(page.selectedSpec()).toBe('Windwalker');
    expect(page.ranks()[4]).toMatchObject({ label: 'Windwalker Monk', rank: 1, total: 2 });
    click(0);
    expect(page.selectedSpec()).toBeUndefined();
    expect(pills().map(pill => pill.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
  });

  it('opens in the spec ?spec= names and keeps it when fixing the name in the address bar', async () => {
    const { page, element } = await open('/PROGTRIX-Evermoon/mythic-plus?spec=Mistweaver');

    expect(page.selectedSpec()).toBe('Mistweaver');
    expect(element.querySelector('.profile-score-value')?.textContent).toBe('60');
    expect(TestBed.inject(Location).path()).toBe('/progtrix-evermoon/mythic-plus?spec=Mistweaver');
  });

  it('ignores a ?spec= the character has not played', async () => {
    const { page } = await open('/progtrix-evermoon/mythic-plus?spec=Blood');

    expect(page.selectedSpec()).toBeUndefined();
    expect(page.shownScore()?.score).toBe(145);
  });

  it('keeps the pill of a character with one spec static', async () => {
    const { page, element } = await open('/tank-evermoon/mythic-plus?spec=Blood');

    expect(element.querySelector('button.spec-pill')).toBeNull();
    expect([...element.querySelectorAll('.spec-pill')]
      .map(pill => [...pill.querySelectorAll(':scope > span:not(.spec-icon)')].map(span => span.textContent?.trim())))
      .toEqual([['Blood', '2 runs']]);
    expect(page.selectedSpec()).toBeUndefined();
  });

  it('opens another character in all their specs', async () => {
    const { harness, page } = await open('/progtrix-evermoon/mythic-plus');
    page.selectSpec('Mistweaver');

    await harness.navigateByUrl('/lili-evermoon/mythic-plus', MythicPlusProfilePageComponent);
    expect(page.selectedSpec()).toBeUndefined();

    await harness.navigateByUrl('/progtrix-evermoon/mythic-plus', MythicPlusProfilePageComponent);
    expect(page.selectedSpec()).toBeUndefined();
  });

  it('finds a name typed in another case and puts the real one in the address bar', async () => {
    const { page } = await open('/progtrix-evermoon/mythic-plus');

    expect(page.player()?.key).toBe('Progtrix|Evermoon');
    expect(TestBed.inject(Location).path()).toBe('/progtrix-evermoon/mythic-plus');
  });

  it('tells the same name on two realms apart by the realm in the URL', async () => {
    const { page } = await open('/progtrix-wod/mythic-plus');
    expect(page.player()?.key).toBe('Progtrix|WoD');
  });

  it('opens the character spelled the way the address capitalizes the name when another differs only in case', async () => {
    const { page, element } = await open('/LILI-evermoon/mythic-plus');

    expect(page.player()?.key).toBe('Lili|Evermoon');
    expect(element.querySelector('.not-found')).toBeNull();
  });

  it('shows a friendly page with a search for a character without runs', async () => {
    const { page, harness, element } = await open('/progtrix-tauri/mythic-plus');

    expect(element.querySelector('.not-found h1')?.textContent).toBe('No Mythic+ runs this season');
    expect(element.querySelector('.not-found p')?.textContent).toContain('on Tauri');
    expect([...element.querySelectorAll('.character-results a')].map(link => link.getAttribute('href'))).toEqual([
      '/progtrix-evermoon/mythic-plus',
      '/progtrix-wod/mythic-plus'
    ]);

    page.searchQuery.set('heal');
    harness.detectChanges();
    expect([...element.querySelectorAll('.result-name')].map(name => name.textContent)).toEqual(['Healer']);
  });

  it('suggests characters from the header search as you type, names that start with it first', async () => {
    const { harness, element } = await open('/progtrix-evermoon/mythic-plus');

    typeInSearch(harness, element, 'l');
    expect(suggestions(element)).toEqual(['Lili', 'LILI', 'Healer']);
    expect([...element.querySelectorAll('app-mythic-plus-character-search li a')].map(link => link.getAttribute('href'))).toEqual([
      '/lili-evermoon/mythic-plus',
      '/lili-evermoon/mythic-plus',
      '/healer-tauri/mythic-plus'
    ]);

    typeInSearch(harness, element, 'zz');
    expect(suggestions(element)).toEqual([]);
    expect(element.querySelector('app-mythic-plus-character-search')?.textContent).toContain('No player by that name.');
  });

  it('opens the top suggestion on Enter and empties the header search', async () => {
    const { harness, page, element } = await open('/progtrix-evermoon/mythic-plus');

    typeInSearch(harness, element, 'l');
    await pressInSearch(harness, element, 'Enter');

    expect(page.player()?.key).toBe('Lili|Evermoon');
    expect(TestBed.inject(Location).path()).toBe('/lili-evermoon/mythic-plus');
    expect(searchBox(element).value).toBe('');
    expect(suggestions(element)).toEqual([]);
  });

  it('opens a clicked suggestion and empties the header search', async () => {
    const { harness, page, element } = await open('/progtrix-evermoon/mythic-plus');

    typeInSearch(harness, element, 'heal');
    (element.querySelector('app-mythic-plus-character-search li a') as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(page.player()?.key).toBe('Healer|Tauri');
    expect(searchBox(element).value).toBe('');
  });

  it('clears the header search on Escape', async () => {
    const { harness, element } = await open('/progtrix-evermoon/mythic-plus');

    typeInSearch(harness, element, 'l');
    await pressInSearch(harness, element, 'Escape');

    expect(searchBox(element).value).toBe('');
    expect(suggestions(element)).toEqual([]);
  });

  it('empties the header search when another character opens', async () => {
    const { harness, element } = await open('/progtrix-evermoon/mythic-plus');

    typeInSearch(harness, element, 'heal');
    await harness.navigateByUrl('/healer-tauri/mythic-plus', MythicPlusProfilePageComponent);
    harness.detectChanges();

    expect(searchBox(element).value).toBe('');
    expect(suggestions(element)).toEqual([]);
  });

  it('follows a teammate link on the same page', async () => {
    const { harness, page } = await open('/progtrix-evermoon/mythic-plus');
    page.toggleRun(page.historyRows()[0].id);

    const next = await harness.navigateByUrl('/healer-tauri/mythic-plus', MythicPlusProfilePageComponent);

    expect(next).toBe(page);
    expect(page.player()?.key).toBe('Healer|Tauri');
    expect(page.expandedRunId()).toBeUndefined();
  });

  describe('runs pager', () => {
    const openThirty = (url: string) => open(url, new FakeDataFiles(undefined, false, index, thirtyRuns));
    const keyLevels = (page: MythicPlusProfilePageComponent) => page.historyRows().map(row => row.keyLevel);
    const pagerStatus = (element: HTMLElement) => element.querySelector('.history .pager-status')?.textContent?.trim();

    function clickPager(harness: RouterTestingHarness, element: HTMLElement, label: string): void {
      [...element.querySelectorAll<HTMLButtonElement>('.history app-pager button')]
        .find(button => button.textContent?.trim() === label)?.click();
      harness.detectChanges();
    }

    it('lists 25 runs a page, newest first, with a pager under them', async () => {
      const { page, element } = await openThirty('/progtrix-evermoon/mythic-plus');

      expect(keyLevels(page)).toEqual(keyLevelsFrom(31, 7));
      expect(element.querySelectorAll('.history tbody tr:not(.details-row)').length).toBe(25);
      expect(pagerStatus(element)).toBe('Page 1 of 2 · 30 runs');
      expect(element.querySelector('.more-runs')).toBeNull();
    });

    it('has no pager for 25 runs or fewer', async () => {
      const { element } = await open('/progtrix-evermoon/mythic-plus');

      expect(element.querySelector('.history app-pager')).toBeNull();
    });

    it('opens the page in the URL and writes the page the pager turns to', async () => {
      const { harness, page, element } = await openThirty('/progtrix-evermoon/mythic-plus?page=2');
      const location = TestBed.inject(Location);
      const section = element.querySelector('section.history') as HTMLElement;
      section.scrollIntoView = vi.fn();

      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?page=2');
      expect(keyLevels(page)).toEqual(keyLevelsFrom(6, 2));
      page.toggleRun(page.historyRows()[0].id);

      clickPager(harness, element, '‹ Prev');
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus');
      expect(section.scrollIntoView).toHaveBeenCalledOnce();
      expect(keyLevels(page)).toEqual(keyLevelsFrom(31, 7));
      expect(page.expandedRunId()).toBeUndefined();

      clickPager(harness, element, 'Last »');
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?page=2');
      expect(pagerStatus(element)).toBe('Page 2 of 2 · 30 runs');
    });

    it('shows the last page for a page past the end', async () => {
      const { page, element } = await openThirty('/progtrix-evermoon/mythic-plus?page=9');

      expect(keyLevels(page)).toEqual(keyLevelsFrom(6, 2));
      expect(pagerStatus(element)).toBe('Page 2 of 2 · 30 runs');
    });

    it('goes back to the first page in the other order or another spec', async () => {
      const { harness, page, element } = await openThirty('/progtrix-evermoon/mythic-plus?page=2');
      const location = TestBed.inject(Location);

      sortBy(harness, element, 'Rank');
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus');
      expect(pagerStatus(element)).toBe('Page 1 of 2 · 30 runs');

      page.goToRunsPage(2);
      page.selectSpec('Windwalker');
      harness.detectChanges();
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?spec=Windwalker');
      expect(pagerStatus(element)).toBe('Page 1 of 2 · 29 runs');

      page.selectSpec('Mistweaver');
      harness.detectChanges();
      expect(keyLevels(page)).toEqual([2]);
      expect(element.querySelector('.history app-pager')).toBeNull();
    });

    it('opens another character on their first page', async () => {
      const { harness, page } = await openThirty('/progtrix-evermoon/mythic-plus?page=2');

      await harness.navigateByUrl('/tank-evermoon/mythic-plus', MythicPlusProfilePageComponent);
      harness.detectChanges();

      expect(page.player()?.key).toBe('Tank|Evermoon');
      expect(keyLevels(page)).toEqual(keyLevelsFrom(31, 7));
    });
  });

  describe('dungeon filter', () => {
    const shownRuns = (page: MythicPlusProfilePageComponent) => page.historyRows().map(row => [row.dungeon.id, row.keyLevel]);
    const everyRun = [['dht', 14], ['nl', 12], ['nl', 15]];
    const triggerLabel = (element: HTMLElement) =>
      element.querySelector('.dungeon-filter .dropdown-trigger .option-label')?.textContent?.trim();
    const pick = (harness: RouterTestingHarness, element: HTMLElement, label: string) => {
      [...element.querySelectorAll<HTMLButtonElement>('.dungeon-filter .dropdown-option')]
        .find(option => option.textContent?.trim() === label)?.click();
      harness.detectChanges();
    };

    it('lists only the runs of the dungeon picked above them, then every dungeon again', async () => {
      const { harness, page, element } = await open('/progtrix-evermoon/mythic-plus');
      const location = TestBed.inject(Location);
      expect(shownRuns(page)).toEqual(everyRun);
      expect(triggerLabel(element)).toBe('All dungeons');
      expect([...element.querySelectorAll('.dungeon-filter .dropdown-option')].map(option => option.textContent?.trim()))
        .toEqual(['All dungeons', "Neltharion's Lair", 'Darkheart Thicket', 'Court of Stars']);

      pick(harness, element, "Neltharion's Lair");
      expect(shownRuns(page)).toEqual([['nl', 12], ['nl', 15]]);
      expect(triggerLabel(element)).toBe("Neltharion's Lair");
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?dungeon=nl');

      pick(harness, element, 'All dungeons');
      expect(shownRuns(page)).toEqual(everyRun);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus');
    });

    it('opens on the dungeon in the URL', async () => {
      const { page, element } = await open('/progtrix-evermoon/mythic-plus?dungeon=dht');

      expect(shownRuns(page)).toEqual([['dht', 14]]);
      expect(triggerLabel(element)).toBe('Darkheart Thicket');
    });

    it('ignores a dungeon the season does not have', async () => {
      const { page, element } = await open('/progtrix-evermoon/mythic-plus?dungeon=nope');

      expect(shownRuns(page)).toEqual(everyRun);
      expect(triggerLabel(element)).toBe('All dungeons');
    });

    it('keeps the dungeon in another spec and says when that spec has no run in it', async () => {
      const { harness, page, element } = await open('/progtrix-evermoon/mythic-plus?dungeon=dht');

      page.selectSpec('Mistweaver');
      harness.detectChanges();

      expect(TestBed.inject(Location).path()).toBe('/progtrix-evermoon/mythic-plus?spec=Mistweaver&dungeon=dht');
      expect(shownRuns(page)).toEqual([]);
      expect(element.querySelector('.history')?.textContent).toContain('No Darkheart Thicket runs as Mistweaver this season.');
    });

    it('goes back to the first page and closes the open run', async () => {
      const { harness, page, element } = await open('/progtrix-evermoon/mythic-plus?page=2',
        new FakeDataFiles(undefined, false, index, thirtyRuns));
      page.toggleRun(page.historyRows()[0].id);

      pick(harness, element, "Neltharion's Lair");

      expect(page.runsPage()).toBe(1);
      expect(page.expandedRunId()).toBeUndefined();
      expect(TestBed.inject(Location).path()).toBe('/progtrix-evermoon/mythic-plus?dungeon=nl');
    });

    it('opens another character with every dungeon', async () => {
      const { harness, page } = await open('/progtrix-evermoon/mythic-plus?dungeon=dht');

      await harness.navigateByUrl('/tank-evermoon/mythic-plus', MythicPlusProfilePageComponent);

      expect(shownRuns(page)).toEqual([['dht', 14], ['nl', 15]]);
    });
  });

  describe('affix filters', () => {
    const openRuns = (url: string) => open(url, new FakeDataFiles(undefined, false, affixIndex, affixRuns));
    const levels = (page: MythicPlusProfilePageComponent) => page.historyRows().map(row => row.keyLevel);
    const affixFilters = (element: HTMLElement) => [...element.querySelectorAll<HTMLElement>('.affix-filter')];
    const triggerLabels = (element: HTMLElement) =>
      affixFilters(element).map(filter => filter.querySelector('.dropdown-trigger .option-label')?.textContent?.trim());
    const offered = (element: HTMLElement) => affixFilters(element).map(filter =>
      [...filter.querySelectorAll('.dropdown-option')].map(option => option.textContent?.trim()));
    const pick = (harness: RouterTestingHarness, element: HTMLElement, dropdown: 'first' | 'second', label: string) => {
      const filter = affixFilters(element)[dropdown === 'first' ? 0 : 1];
      [...(filter?.querySelectorAll<HTMLButtonElement>('.dropdown-option') ?? [])]
        .find(option => option.textContent?.trim() === label)?.click();
      harness.detectChanges();
    };
    const secondIsDisabled = (element: HTMLElement) =>
      affixFilters(element)[1]?.querySelector<HTMLButtonElement>('.dropdown-trigger')?.disabled;
    const everyLevel = [15, 12, 11, 6, 8, 2];
    const everyAffix = ['All affixes', 'Teeming', 'Sanguine', 'Volcanic', 'Skittish', 'Tyrannical', 'Fortified'];

    it('offers every affix first, and nothing second until one is picked', async () => {
      const { page, element } = await openRuns('/progtrix-evermoon/mythic-plus');

      expect(offered(element)).toEqual([everyAffix, ['All affixes']]);
      expect(secondIsDisabled(element)).toBe(true);
      expect(triggerLabels(element)).toEqual(['All affixes', 'All affixes']);
      expect(levels(page)).toEqual(everyLevel);
    });

    it('offers second only the affixes that appeared with the first this season, in any order', async () => {
      const { harness, element } = await openRuns('/progtrix-evermoon/mythic-plus');

      pick(harness, element, 'first', 'Sanguine');
      expect(offered(element)).toEqual([everyAffix, ['All affixes', 'Volcanic', 'Tyrannical', 'Fortified']]);
      expect(secondIsDisabled(element)).toBe(false);

      pick(harness, element, 'first', 'Volcanic');
      expect(offered(element)[1]).toEqual(['All affixes', 'Sanguine', 'Tyrannical', 'Fortified']);

      pick(harness, element, 'first', 'Skittish');
      expect(offered(element)[1]).toEqual(['All affixes', 'Teeming', 'Fortified']);
    });

    it('lists the runs with one affix, then with both in Fortified and Tyrannical weeks alike, then every run', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus');
      const location = TestBed.inject(Location);

      pick(harness, element, 'first', 'Sanguine');
      expect(levels(page)).toEqual([15, 12, 6, 8]);
      expect(triggerLabels(element)).toEqual(['Sanguine', 'All affixes']);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?affixes=sanguine');

      pick(harness, element, 'second', 'Volcanic');
      expect(levels(page)).toEqual([15, 12, 8]);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?affixes=sanguine,volcanic');

      pick(harness, element, 'second', 'All affixes');
      expect(levels(page)).toEqual([15, 12, 6, 8]);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?affixes=sanguine');

      pick(harness, element, 'first', 'All affixes');
      expect(levels(page)).toEqual(everyLevel);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus');
    });

    it('keeps the second affix while it still fits a new first one, and drops it otherwise', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus?affixes=sanguine,fortified');
      const location = TestBed.inject(Location);
      expect(levels(page)).toEqual([15]);

      pick(harness, element, 'first', 'Volcanic');
      expect(triggerLabels(element)).toEqual(['Volcanic', 'Fortified']);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?affixes=volcanic,fortified');

      pick(harness, element, 'first', 'Tyrannical');
      expect(triggerLabels(element)).toEqual(['Tyrannical', 'All affixes']);
      expect(levels(page)).toEqual([12]);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus?affixes=tyrannical');

      pick(harness, element, 'second', 'Volcanic');
      pick(harness, element, 'first', 'All affixes');
      expect(triggerLabels(element)).toEqual(['All affixes', 'All affixes']);
      expect(location.path()).toBe('/progtrix-evermoon/mythic-plus');
    });

    it('opens on the affixes in the URL, together with the dungeon and the spec', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus?dungeon=nl&affixes=volcanic,sanguine');

      expect(triggerLabels(element)).toEqual(['Volcanic', 'Sanguine']);
      expect(levels(page)).toEqual([15, 12]);

      page.selectSpec('Mistweaver');
      harness.detectChanges();
      expect(levels(page)).toEqual([12]);
      expect(TestBed.inject(Location).path())
        .toBe('/progtrix-evermoon/mythic-plus?spec=Mistweaver&dungeon=nl&affixes=volcanic,sanguine');
    });

    it('filters only the run list', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus');
      const before = [page.summary(), page.dungeonBests(), page.shownScore()?.score];

      pick(harness, element, 'first', 'Skittish');

      expect(levels(page)).toEqual([]);
      expect([page.summary(), page.dungeonBests(), page.shownScore()?.score]).toEqual(before);
    });

    it('says when no run had the affixes', async () => {
      const { element } = await openRuns('/progtrix-evermoon/mythic-plus?dungeon=dht&affixes=skittish,teeming');

      expect(element.querySelector('.history')?.textContent)
        .toContain('No Darkheart Thicket runs with Skittish and Teeming this season.');
    });

    it('goes back to the first page and closes the open run', async () => {
      const { harness, page, element } = await open('/progtrix-evermoon/mythic-plus?page=2',
        new FakeDataFiles(undefined, false, affixIndex, thirtyRuns));
      page.toggleRun(page.historyRows()[0].id);

      pick(harness, element, 'first', 'Sanguine');

      expect(page.runsPage()).toBe(1);
      expect(page.expandedRunId()).toBeUndefined();
      expect(TestBed.inject(Location).path()).toBe('/progtrix-evermoon/mythic-plus?affixes=sanguine');
    });

    it('opens another character with every affix', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus?affixes=teeming');

      await harness.navigateByUrl('/tank-evermoon/mythic-plus', MythicPlusProfilePageComponent);
      harness.detectChanges();

      expect(triggerLabels(element)).toEqual(['All affixes', 'All affixes']);
      expect(levels(page)).toEqual(everyLevel);
    });
  });

  describe('run sorting', () => {
    const openRuns = (url: string) => open(url, new FakeDataFiles(undefined, false, affixIndex, {
      nl: [
        [15, 1900000, unix('2026-09-18T18:00:00Z'), 148, [8, 3, 10], [[0, 0], [1, 1]]],
        [10, 1100000, unix('2026-09-19T18:00:00Z'), 101, [8, 3, 10], [[0, 0], [1, 1]]],
        [12, 1300000, unix('2026-09-20T18:00:00Z'), 125, [5, 2, 10], [[0, 0], [1, 1]]]
      ],
      dht: [],
      cos: []
    }));
    const levels = (page: MythicPlusProfilePageComponent) => page.historyRows().map(row => row.keyLevel);
    const sortedHeadings = (element: HTMLElement) => [...element.querySelectorAll('.runs-table th[aria-sort]')]
      .map(heading => [heading.textContent?.trim(), heading.getAttribute('aria-sort')]);

    it('sorts by a column heading, and reverses it on a second click', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus');
      expect(sortHeadings(element).map(button => button.textContent?.trim())).toEqual(['Rank', 'Level', 'Time', 'Score', 'Completed ▼']);
      expect(levels(page)).toEqual([12, 10, 15]);

      sortBy(harness, element, 'Level');
      expect(levels(page)).toEqual([15, 12, 10]);
      expect(sortedHeadings(element)).toEqual([['Level ▼', 'descending']]);

      sortBy(harness, element, 'Level');
      expect(levels(page)).toEqual([10, 12, 15]);
      expect(sortedHeadings(element)).toEqual([['Level ▲', 'ascending']]);

      sortBy(harness, element, 'Time');
      expect(levels(page)).toEqual([10, 12, 15]);
      expect(sortedHeadings(element)).toEqual([['Time ▼', 'ascending']]);

      sortBy(harness, element, 'Score');
      expect(levels(page)).toEqual([15, 12, 10]);
      expect(sortedHeadings(element)).toEqual([['Score ▼', 'descending']]);
    });

    it('keeps the order through the filters and their reset', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus?affixes=sanguine');
      sortBy(harness, element, 'Level');
      expect(levels(page)).toEqual([15, 10]);

      element.querySelector<HTMLButtonElement>('.history .filter-reset')?.click();
      harness.detectChanges();
      expect(levels(page)).toEqual([15, 12, 10]);
    });

    it('has no sort dropdown beside the table, whose headings sort', async () => {
      const { element } = await openRuns('/progtrix-evermoon/mythic-plus');

      expect(element.querySelector('.sort-filter')).toBeNull();
    });

    it('sorts the cards, which have no headings, with a dropdown', async () => {
      vi.stubGlobal('matchMedia', (media: string) => ({
        media,
        matches: media.includes('max-width: 900px') || media.includes('prefers-reduced-motion: reduce'),
        addEventListener: () => undefined,
        removeEventListener: () => undefined
      }));
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus');
      const options = [...element.querySelectorAll<HTMLButtonElement>('.sort-filter .dropdown-option')];
      expect(options.map(option => option.textContent?.trim())).toEqual([
        'Newest first', 'Oldest first', 'Highest score first', 'Lowest score first',
        'Highest key first', 'Lowest key first', 'Fastest first', 'Slowest first'
      ]);

      options.find(option => option.textContent?.trim() === 'Slowest first')?.click();
      harness.detectChanges();

      expect(levels(page)).toEqual([15, 12, 10]);
      expect(element.querySelector('.sort-filter .dropdown-trigger')?.textContent?.trim()).toBe('Slowest first');
    });
  });

  describe('runs toolbar', () => {
    const openRuns = (url: string) => open(url, new FakeDataFiles(undefined, false, affixIndex, affixRuns));
    const reset = (element: HTMLElement) => element.querySelector<HTMLButtonElement>('.history .filter-reset');

    it('names the section for screen readers only and has no line of text', async () => {
      const { element } = await openRuns('/progtrix-evermoon/mythic-plus');

      expect(element.querySelector('#history-title')?.className).toBe('visually-hidden');
      expect(element.querySelector('.history > header p')).toBeNull();
    });

    it('has nothing to reset until a run filter is picked', async () => {
      const { harness, page, element } = await openRuns('/progtrix-evermoon/mythic-plus');
      expect(reset(element)?.disabled).toBe(true);

      page.setDungeon('nl');
      harness.detectChanges();
      expect(reset(element)?.disabled).toBe(false);
    });

    it('resets the dungeon and both affixes, and keeps the spec', async () => {
      const { harness, page, element } = await openRuns(
        '/progtrix-evermoon/mythic-plus?spec=Windwalker&dungeon=nl&affixes=sanguine,volcanic');
      expect(page.historyRows().map(row => row.keyLevel)).toEqual([15]);

      reset(element)?.click();
      harness.detectChanges();

      expect(page.historyRows().map(row => row.keyLevel)).toEqual([15, 11, 6, 8, 2]);
      expect([...element.querySelectorAll('.history-filters .dropdown-trigger .option-label')].map(label => label.textContent?.trim()))
        .toEqual(['All dungeons', 'All affixes', 'All affixes']);
      expect(reset(element)?.disabled).toBe(true);
      expect(TestBed.inject(Location).path()).toBe('/progtrix-evermoon/mythic-plus?spec=Windwalker');
    });
  });

  it('loads everything again once when the dungeon files come from a newer export', async () => {
    const dataFiles = new FakeDataFiles('bbbbbbbbbbbb');
    const { page } = await open('/progtrix-evermoon/mythic-plus', dataFiles);

    expect(dataFiles.refreshes).toBe(1);
    expect(page.loadError()).toBeUndefined();
    expect(page.player()?.key).toBe('Progtrix|Evermoon');
  });

  it('reports a mismatch a fresh load does not fix', async () => {
    const dataFiles = new FakeDataFiles('bbbbbbbbbbbb', true);
    const { page } = await open('/progtrix-evermoon/mythic-plus', dataFiles);

    expect(dataFiles.refreshes).toBe(1);
    expect(page.loadError()).toBe(NEWER_DATA_MESSAGE);
  });
});
