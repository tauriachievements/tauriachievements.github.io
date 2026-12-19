import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MythicPlusDungeonFile, MythicPlusIndex, MythicPlusPlayerEntry, NEWER_DATA_MESSAGE } from './mythic-plus';
import { MythicPlusPageComponent } from './mythic-plus-page.component';
import { DataFileService } from '../../core/data-file.service';

function exportOf(tables: string, players: MythicPlusPlayerEntry[]): { index: MythicPlusIndex; cos: MythicPlusDungeonFile } {
  return {
    index: {
      version: 1,
      tables,
      season: { id: 'legion-s1', name: 'Legion Season 1', raid: 'Emerald Nightmare', startDate: '2026-09-16' },
      dungeons: [{ id: 'cos', challengeId: 210, shortName: 'COS', name: 'Court of Stars', timerSeconds: 1800, icon: '', runCount: 1, bestScore: 196 }],
      affixes: [],
      specs: [{ class: 11, name: 'Restoration', role: 'healer' }],
      players
    } as MythicPlusIndex,
    cos: { version: 1, dungeon: 'cos', tables, runs: [[19, 1297289, 1791293804, 196, [], [[0, 0]]]] }
  };
}

const oct5 = exportOf('aaaaaaaaaaaa', [['Fellicia', 'Evermoon', 'Yin Yang', 9, 1, 1]]);
const oct7 = exportOf('bbbbbbbbbbbb', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);

class FakeDataFiles {
  refreshes = 0;
  fetches = 0;
  constructor(private held: MythicPlusIndex, private readonly deployed: ReturnType<typeof exportOf>) {}

  getJson<T>(): Observable<T> {
    return of(this.held as T);
  }

  fetchJson<T>(): Observable<T> {
    this.fetches++;
    return of(this.deployed.cos as T);
  }

  refresh(): void {
    this.refreshes++;
    this.held = this.deployed.index;
  }
}

function createPage(dataFiles: FakeDataFiles): MythicPlusPageComponent {
  TestBed.configureTestingModule({
    imports: [MythicPlusPageComponent],
    providers: [provideRouter([]), { provide: DataFileService, useValue: dataFiles }]
  });
  const page = TestBed.createComponent(MythicPlusPageComponent).componentInstance;
  page.ngOnInit();
  return page;
}

describe('MythicPlusPageComponent data from two exports', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => undefined));

  it('loads the index again when a dungeon file belongs to a newer export', () => {
    const dataFiles = new FakeDataFiles(oct5.index, oct7);
    const page = createPage(dataFiles);

    expect(dataFiles.refreshes).toBe(1);
    expect(page.loadError()).toBeUndefined();
    const healer = page.runsByDungeon().get('cos')?.[0].roster[0];
    expect(healer).toMatchObject({ name: 'Exkeito', class: 11, spec: 'Restoration' });
  });

  it('reports a mismatch that a fresh load does not fix instead of reloading again', () => {
    const dataFiles = new FakeDataFiles(oct5.index, oct7);
    dataFiles.refresh = () => dataFiles.refreshes++;
    const page = createPage(dataFiles);

    expect(dataFiles.refreshes).toBe(1);
    expect(page.loadError()).toBe(NEWER_DATA_MESSAGE);
    expect(page.runsByDungeon().size).toBe(0);
  });

  it('reads files from the same export without reloading', () => {
    const dataFiles = new FakeDataFiles(oct7.index, oct7);
    const page = createPage(dataFiles);

    expect(dataFiles.refreshes).toBe(0);
    expect(page.runsByDungeon().get('cos')?.[0].roster[0].name).toBe('Exkeito');
  });

  it('maps compact scan changes to overall season player rows only', () => {
    const movement = exportOf('dddddddddddd', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);
    movement.index.previousGeneratedAt = '2026-10-07T09:30:00Z';
    movement.index.players.push(['Gone', 'Tauri', '', 11, 4, 0], ['Left', 'Tauri', '', 11, 4, 0]);
    movement.index.scores = [[196, 1297289, 4.5, 0], [], []];
    movement.index.departed = [[1, 250, 1500000], [2, 200, 1500000]];
    const page = createPage(new FakeDataFiles(movement.index, movement));

    expect(page.pagedPlayers()[0]).toMatchObject({
      key: 'Exkeito|Evermoon',
      change: { score: 4.5, rank: 2 },
      newSinceLastScan: false
    });

    page.selectDungeon('cos');
    expect(page.pagedPlayers()[0].change).toBeUndefined();
    expect(page.pagedPlayers()[0].newSinceLastScan).toBe(false);
  });

  it('marks the best run that raised a player\'s score since the last scan, only while the change shows', () => {
    const raised = exportOf('eeeeeeeeeeee', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);
    raised.index.previousGeneratedAt = '2026-10-06T09:00:00Z';
    raised.index.scores = [[196, 1297289, 4.5, 0]];
    raised.cos.runs.push([17, 1500000, Date.parse('2026-10-05T11:00:00Z') / 1000, 180, [], [[0, 0]]]);
    const page = createPage(new FakeDataFiles(raised.index, raised));

    expect(page.pagedPlayers()[0].bests.map(best => best?.raisedScore)).toEqual([true]);
    expect(page.pagedPlayers()[0].bests[0]?.previousBest).toEqual({ keyLevel: 17, timed: true, points: 90 });

    page.selectDungeon('cos');
    expect(page.pagedPlayers()[0].bests.map(best => best?.raisedScore)).toEqual([false]);
  });

  it('marks the key that raised the score of a class and spec view, whatever the overall score did', () => {
    const flat = exportOf('gggggggggggg', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);
    flat.index.previousGeneratedAt = '2026-10-06T09:00:00Z';
    flat.index.scores = [[196, 1297289, 0, 0]];
    flat.cos.runs.push([17, 1500000, Date.parse('2026-10-05T11:00:00Z') / 1000, 180, [], [[0, 0]]]);
    const page = createPage(new FakeDataFiles(flat.index, flat));

    page.setClassFilter(11);
    page.setSpecFilter('Restoration');
    expect(page.pagedPlayers()[0].bests.map(best => best?.raisedScore)).toEqual([true]);
    expect(page.pagedPlayers()[0].bests[0]?.previousBest).toEqual({ keyLevel: 17, timed: true, points: 90 });
    expect(page.pagedPlayers()[0].change).toEqual({ score: 8 });
    expect(page.pagedPlayers()[0].newSinceLastScan).toBe(false);

    page.setRole('healer');
    expect(page.pagedPlayers()[0].bests.map(best => best?.raisedScore)).toEqual([true]);
  });

  it('marks no key of a character new since the last scan on a filtered view', () => {
    const fresh = exportOf('hhhhhhhhhhhh', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);
    fresh.index.previousGeneratedAt = '2026-10-06T09:00:00Z';
    fresh.index.scores = [[196, 1297289]];
    const page = createPage(new FakeDataFiles(fresh.index, fresh));

    page.setClassFilter(11);
    expect(page.pagedPlayers()[0].bests.map(best => best?.raisedScore)).toEqual([false]);
  });

  it('marks no run when the score did not go up since the last scan', () => {
    const flat = exportOf('ffffffffffff', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);
    flat.index.previousGeneratedAt = '2026-10-06T09:00:00Z';
    flat.index.scores = [[196, 1297289, 0, 0]];
    const page = createPage(new FakeDataFiles(flat.index, flat));

    expect(page.pagedPlayers()[0].bests.map(best => best?.raisedScore)).toEqual([false]);
  });
});

describe('MythicPlusPageComponent character and realm in the URL', () => {
  const both = exportOf('cccccccccccc', [['Exkeito', 'Evermoon', '', 11, 4, 0], ['Napim', 'Tauri', '', 11, 4, 0]]);
  both.cos.runs = [
    [19, 1297289, 1791293804, 196, [], [[0, 0], [1, 0]]],
    [15, 1297289, 1791293904, 160, [], [[1, 0]]]
  ];

  async function open(url: string): Promise<MythicPlusPageComponent> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: new FakeDataFiles(both.index, both) }
      ]
    });
    const harness = await RouterTestingHarness.create();
    return harness.navigateByUrl(url, MythicPlusPageComponent);
  }

  it('shows only the runs of the character a profile links to, matched to the export', async () => {
    const page = await open('/mythic-plus?character=napim-tauri');

    expect(page.characterFilter()).toMatchObject({ key: 'Napim|Tauri', name: 'Napim', realm: 'Tauri', color: '#ff7d0a' });
    expect(page.characterFilter()?.profileLink).toEqual(['/napim-tauri', 'mythic-plus']);
    expect(page.filteredRows().length).toBe(2);
  });

  it('ranks the players of one realm', async () => {
    const page = await open('/mythic-plus?view=players&realm=evermoon');

    expect(page.filteredPlayers().map(entry => entry.player.member.name)).toEqual(['Exkeito']);
    expect(page.realmOptions().map(option => option.label)).toEqual(['All realms', 'Evermoon', 'Tauri']);
    expect(page.activeFilterLabels()).toEqual(['Evermoon']);
  });

  it('leaves the rows kept for players who left out of the realms and the ?character= match', async () => {
    const left = exportOf('gggggggggggg', [
      ['Exkeito', 'Evermoon', '', 11, 4, 0],
      ['Napim', 'Tauri', '', 11, 4, 0],
      ['Gone', 'WoD', '', 11, 4, 0],
      ['Left', 'WoD', '', 11, 4, 0],
      ['Away', 'WoD', '', 11, 4, 0]
    ]);
    left.index.scores = [[196, 1297289], [160, 1297289], [], [], []];
    left.cos.runs = both.cos.runs;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: new FakeDataFiles(left.index, left) }
      ]
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/mythic-plus?character=gone-wod', MythicPlusPageComponent);

    expect(page.realmOptions().map(option => option.label)).toEqual(['All realms', 'Evermoon', 'Tauri']);
    expect(page.characterFilter()?.color).toBe('#e0e0e0');
  });

  it('opens the players view with the class and spec selected from the popularity chart', async () => {
    const page = await open('/mythic-plus');

    page.showSpecPlayers({ classId: 11, spec: 'Restoration' });

    expect(page.view()).toBe('players');
    expect(page.classFilter()).toBe(11);
    expect(page.specFilter()).toBe('Restoration');
    expect(page.activeFilterLabels()).toEqual(['Druid', 'Restoration']);
  });
});

describe('MythicPlusPageComponent roles', () => {
  const roles = exportOf('dddddddddddd', [['Exkeito', 'Evermoon', '', 11, 4, 0], ['Napim', 'Tauri', '', 11, 4, 0]]);
  roles.index.specs = [
    { class: 11, name: 'Restoration', role: 'healer' },
    { class: 11, name: 'Guardian', role: 'tank' },
    { class: 11, name: 'Feral', role: 'dps' },
    { class: 11, name: 'Balance', role: 'dps' }
  ];
  roles.cos.runs = [
    [19, 1297289, 1791293804, 196, [], [[0, 0], [1, 1]]],
    [15, 1297289, 1791293904, 160, [], [[1, 0]]],
    [12, 1297289, 1791294004, 140, [], [[0, 2], [1, 3]]]
  ];

  async function open(url: string): Promise<MythicPlusPageComponent> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: new FakeDataFiles(roles.index, roles) }
      ]
    });
    const harness = await RouterTestingHarness.create();
    return harness.navigateByUrl(url, MythicPlusPageComponent);
  }

  const ladder = (page: MythicPlusPageComponent) =>
    page.filteredPlayers().map(entry => [entry.player.member.name, entry.player.score]);

  it('ranks each role on the runs played in it', async () => {
    const page = await open('/mythic-plus?view=players&role=healer');

    expect(page.roleFilter()).toBe('healer');
    expect(ladder(page)).toEqual([['Exkeito', 98], ['Napim', 80]]);

    page.setRole('tank');
    expect(ladder(page)).toEqual([['Napim', 98]]);
  });

  it('ranks the melee or the ranged damage dealers and keeps the role in the address bar', async () => {
    const page = await open('/mythic-plus?view=players&role=melee');
    expect(ladder(page)).toEqual([['Exkeito', 70]]);

    page.setRole('ranged');
    expect(ladder(page)).toEqual([['Napim', 70]]);
    expect(TestBed.inject(Location).path()).toBe('/mythic-plus?view=players&role=ranged');
  });

  it('keeps the spec chart role in the address bar, apart from the ladder role', async () => {
    const page = await open('/mythic-plus?chartRole=healer');
    const location = TestBed.inject(Location);
    expect([page.chartRole(), page.roleFilter()]).toEqual(['healer', undefined]);

    page.setChartRole('melee');
    expect(location.path()).toBe('/mythic-plus?chartRole=melee');

    page.setChartRole(undefined);
    expect(location.path()).toBe('/mythic-plus');
  });

  it('picks a role on Players and goes back to every role', async () => {
    const page = await open('/mythic-plus?view=players');
    const location = TestBed.inject(Location);

    page.setRole('healer');
    expect([ladder(page), location.path()]).toEqual([[['Exkeito', 98], ['Napim', 80]], '/mythic-plus?view=players&role=healer']);

    page.setRole(undefined);
    expect([ladder(page), location.path()]).toEqual([[['Exkeito', 98], ['Napim', 98]], '/mythic-plus?view=players']);
  });

  it("fits the class and spec to the role, picking the class's only spec of it", async () => {
    const page = await open('/mythic-plus?view=players&class=11&spec=Feral');

    page.setRole('tank');
    expect([page.classFilter(), page.specFilter(), ladder(page)]).toEqual([11, 'Guardian', [['Napim', 98]]]);
    expect(TestBed.inject(Location).path()).toBe('/mythic-plus?view=players&class=11&spec=Guardian&role=tank');
    expect(page.classOptions().map(option => option.label)).toEqual([
      'All classes', 'Death Knight', 'Demon Hunter', 'Druid', 'Monk', 'Paladin', 'Warrior'
    ]);
    expect(page.specOptions().map(option => option.label)).toEqual(['All specs', 'Guardian']);

    page.setClassFilter(undefined);
    page.setClassFilter(11);
    expect(page.specFilter()).toBe('Guardian');
  });

  it("fits a link's class and spec to its role", async () => {
    const page = await open('/mythic-plus?view=players&role=dps&class=11&spec=Guardian');

    expect([page.roleFilter(), page.classFilter(), page.specFilter()]).toEqual(['dps', 11, undefined]);
  });

  it('resets the role with the realm, class and spec', async () => {
    const page = await open('/mythic-plus?view=players&role=dps&realm=tauri');
    expect(page.activeFilterLabels()).toEqual(['DPS', 'Tauri']);

    page.resetFilters();
    expect([page.roleFilter(), page.realmFilter(), page.activeFilterLabels()]).toEqual([undefined, undefined, []]);
    expect(TestBed.inject(Location).path()).toBe('/mythic-plus?view=players');
  });

  it('keeps the role, like the other filters, across Runs and back', async () => {
    const page = await open('/mythic-plus?view=players&role=healer');
    const location = TestBed.inject(Location);

    page.setView('runs');
    expect(location.path()).toBe('/mythic-plus');

    page.setView('players');
    expect([page.roleFilter(), location.path()]).toEqual(['healer', '/mythic-plus?view=players&role=healer']);
  });

  it('shows Runs, Players and Guilds, and the role dropdown right after Reset', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: new FakeDataFiles(roles.index, roles) }
      ]
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/mythic-plus?view=players', MythicPlusPageComponent);
    harness.detectChanges();
    const element = harness.routeNativeElement as HTMLElement;

    expect([...element.querySelectorAll('.toolbar-actions .view-switch button')].map(button => button.textContent?.trim()))
      .toEqual(['Runs', 'Players', 'Guilds']);
    expect([...element.querySelectorAll('#mythic-plus-filters .filter-reset, #mythic-plus-filters [id$="Trigger"]')]
      .map(node => node.id || node.textContent?.trim()))
      .toEqual(['Reset', 'mythicPlusRoleTrigger', 'mythicPlusRealmTrigger', 'mythicPlusClassTrigger', 'mythicPlusSpecTrigger']);
    expect(element.querySelector('#mythicPlusRoleTrigger')?.closest('.filter-slot')?.classList).toContain('collapsible-filter');
  });
});

describe('MythicPlusPageComponent invalid runs', () => {
  const reason = 'Court of Stars +17 or higher, before the 9 November fixes';

  async function open(data: ReturnType<typeof exportOf>) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: new FakeDataFiles(data.index, data) }
      ]
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/mythic-plus', MythicPlusPageComponent);
    harness.detectChanges();
    return { page, element: harness.routeNativeElement as HTMLElement };
  }

  it('ranks without the invalid runs and links to their list', async () => {
    const data = exportOf('dddddddddddd', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);
    data.index.dungeons[0] = { ...data.index.dungeons[0], invalidRunCount: 1 };
    data.cos.runs = [
      [20, 1297289, 1791293804, 205, [], [[0, 0]], reason],
      [15, 1297289, 1791293904, 160, [], [[0, 0]]]
    ];

    const { page, element } = await open(data);

    expect(page.filteredRows().map(row => [row.rank, row.run.score])).toEqual([[1, 160]]);
    const link = element.querySelector('.period-bar a.invalid-link');
    expect(link?.getAttribute('href')).toBe('/mythic-plus/invalid');
    expect(link?.nextElementSibling?.classList).toContain('scores-link');
  });

  it('has no link while every run counts', async () => {
    const { element } = await open(exportOf('eeeeeeeeeeee', [['Exkeito', 'Evermoon', '', 11, 4, 0]]));

    expect(element.querySelector('a.invalid-link')).toBeNull();
  });
});

describe('MythicPlusPageComponent seasons', () => {
  const seasons = exportOf('hhhhhhhhhhhh', [['Exkeito', 'Evermoon', '', 11, 4, 0]]);
  seasons.cos.runs = [[19, 1297289, 1791293804, 196, [9, 7, 13], [[0, 0]]]];

  async function open(url: string) {
    const dataFiles = new FakeDataFiles(seasons.index, seasons);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: dataFiles }
      ]
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(url, MythicPlusPageComponent);
    harness.detectChanges();
    return { harness, page, dataFiles, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
  }

  const texts = (element: HTMLElement, selector: string) =>
    [...element.querySelectorAll(selector)].map(node => node.textContent?.trim());
  const shownSeason = (element: HTMLElement) =>
    element.querySelector('#mythicPlusSeasonTrigger .trigger-current')?.textContent?.trim();
  const weekToggle = (element: HTMLElement) => element.querySelector<HTMLButtonElement>('.period-bar .week-toggle');

  it('picks the season from a dropdown of the exported season and Season 2, with This week as a toggle beside it', async () => {
    const { element } = await open('/mythic-plus');

    expect(shownSeason(element)).toBe('Season 1 - Patch 7.0.3');
    expect(texts(element, '#mythicPlusSeasonMenu [role="option"]')).toEqual(['Season 1 - Patch 7.0.3', 'Season 2 - Patch 7.1.0']);
    const week = weekToggle(element);
    expect([week?.textContent?.trim(), week?.getAttribute('aria-pressed'), week?.disabled]).toEqual(['This week', 'false', false]);
  });

  it('turns This week on and off, keeping it in the address bar', async () => {
    const { harness, page, element, location } = await open('/mythic-plus');

    weekToggle(element)?.click();
    harness.detectChanges();
    expect([page.period(), location.path(), weekToggle(element)?.getAttribute('aria-pressed')])
      .toEqual(['week', '/mythic-plus?period=week', 'true']);

    weekToggle(element)?.click();
    harness.detectChanges();
    expect([page.period(), location.path()]).toEqual(['season', '/mythic-plus']);
  });

  it('keeps the performance chart in the address bar and leaves popularity out', async () => {
    const { harness, element, location } = await open('/mythic-plus');
    const chartButtons = [...element.querySelectorAll<HTMLButtonElement>('.spec-chart .view-filter button')];

    chartButtons.find(button => button.textContent?.trim() === 'Performance')?.click();
    harness.detectChanges();
    expect(location.path()).toBe('/mythic-plus?chart=performance');

    chartButtons.find(button => button.textContent?.trim() === 'Popularity')?.click();
    harness.detectChanges();
    expect(location.path()).toBe('/mythic-plus');
  });

  it('opens a shared performance chart link', async () => {
    const { element } = await open('/mythic-plus?chart=performance');

    expect(element.querySelector('.spec-chart h2')?.textContent).toContain('Spec Performance');
    expect(element.querySelector('.spec-chart .view-filter button[aria-pressed="true"]')?.textContent?.trim())
      .toBe('Performance');
  });

  it('opens the Season 2 waiting room from the address bar without downloading a dungeon file', async () => {
    const { element, dataFiles } = await open('/mythic-plus?season=legion-s2');

    expect(shownSeason(element)).toBe('Season 2 - Patch 7.1.0');
    expect(element.querySelector('app-mythic-plus-season-waiting h2')?.textContent).toContain('Season 2 - Patch 7.1.0');
    expect(element.querySelector('.dungeon-picker')).toBeNull();
    expect(weekToggle(element)?.disabled).toBe(true);
    expect(dataFiles.fetches).toBe(0);
  });

  it('switches This week off for Season 2 and keeps the season in the address bar', async () => {
    const { page, location } = await open('/mythic-plus?period=week');

    page.pickSeason('legion-s2');

    expect([page.period(), location.path()]).toEqual(['season', '/mythic-plus?season=legion-s2']);
  });

  it('leaves the queue for the exported season and loads its runs', async () => {
    const { harness, page, element, dataFiles, location } = await open('/mythic-plus?season=legion-s2');

    element.querySelector<HTMLButtonElement>('app-mythic-plus-season-waiting .leave-queue')?.click();
    harness.detectChanges();

    expect(location.path()).toBe('/mythic-plus');
    expect(dataFiles.fetches).toBe(1);
    expect(page.dungeonRuns().length).toBe(1);
    expect(element.querySelector('.dungeon-picker')).not.toBeNull();
  });
});

describe('MythicPlusPageComponent Fortified and Tyrannical runs', () => {
  const weeks = exportOf('wwwwwwwwwwww', [['Exkeito', 'Evermoon', '', 11, 4, 0], ['Napim', 'Tauri', '', 11, 4, 0]]);
  weeks.index.affixes = [
    { id: 9, name: 'Tyrannical', level: 10, icon: 'tyrannical.png', description: '' },
    { id: 10, name: 'Fortified', level: 10, icon: 'fortified.png', description: '' }
  ];
  weeks.cos.runs = [
    [20, 1297289, 1791293804, 200, [10, 7, 13], [[0, 0]]],
    [19, 1297289, 1791898604, 190, [9, 7, 13], [[1, 0]]],
    [18, 1297289, 1791898704, 180, [9, 7, 13], [[0, 0]]]
  ];

  async function open(url: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: new FakeDataFiles(weeks.index, weeks) }
      ]
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(url, MythicPlusPageComponent);
    harness.detectChanges();
    return { harness, page, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
  }

  const weekButtons = (element: HTMLElement) => [...element.querySelectorAll<HTMLButtonElement>('.toolbar .week-switch button')];
  const pick = (element: HTMLElement, label: string) =>
    weekButtons(element).find(button => button.textContent?.trim() === label)?.click();
  const ladder = (page: MythicPlusPageComponent) => page.pagedRows().map(row => [row.rank, row.keyLevel]);

  it('shows All, Fortified and Tyrannical with their affix icons beside Best and Latest, on Runs only', async () => {
    const { harness, page, element } = await open('/mythic-plus');

    expect(weekButtons(element).map(button => [button.textContent?.trim(), button.getAttribute('aria-pressed')]))
      .toEqual([['All', 'true'], ['Fortified', 'false'], ['Tyrannical', 'false']]);
    expect([...element.querySelectorAll<HTMLImageElement>('.week-switch img')].map(icon => icon.getAttribute('src')))
      .toEqual(['fortified.png', 'tyrannical.png']);

    page.setView('players');
    harness.detectChanges();
    expect(weekButtons(element)).toEqual([]);
  });

  it('ranks the Tyrannical runs on their own and keeps the choice in the address bar', async () => {
    const { harness, page, element, location } = await open('/mythic-plus');
    expect(ladder(page)).toEqual([[1, 20], [2, 19], [3, 18]]);

    pick(element, 'Tyrannical');
    harness.detectChanges();
    expect([ladder(page), page.resultCount(), location.path()])
      .toEqual([[[1, 19], [2, 18]], 2, '/mythic-plus?affix=tyrannical']);
    expect(weekButtons(element).map(button => button.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);

    pick(element, 'All');
    harness.detectChanges();
    expect([ladder(page), location.path()]).toEqual([[[1, 20], [2, 19], [3, 18]], '/mythic-plus']);
  });

  it('opens a shared Fortified link for one dungeon and keeps it across Players and back', async () => {
    const { harness, page, location } = await open('/mythic-plus?dungeon=cos&affix=fortified');
    expect(ladder(page)).toEqual([[1, 20]]);

    page.setView('players');
    harness.detectChanges();
    expect([page.pagedPlayers().length, location.path()]).toEqual([2, '/mythic-plus?dungeon=cos&view=players']);

    page.setView('runs');
    harness.detectChanges();
    expect([ladder(page), location.path()]).toEqual([[[1, 20]], '/mythic-plus?dungeon=cos&affix=fortified']);
  });

  it('names the week type in the summary of one character\'s runs', async () => {
    const { page } = await open('/mythic-plus?affix=tyrannical&character=Exkeito-Evermoon');

    expect(ladder(page)).toEqual([[2, 18]]);
    expect(page.characterSummary()).toMatchObject({ count: 1, unit: 'Tyrannical Mythic+ run', scope: 'this season' });
  });
});

describe('MythicPlusPageComponent guilds', () => {
  const guilds = exportOf('gggggggggggg', [
    ['Exkeito', 'Evermoon', 'Outlaws', 11, 4, 0],
    ['Napim', 'Tauri', '', 11, 4, 0],
    ['Larahh', 'Tauri', 'Miracle', 11, 4, 0]
  ]);
  guilds.index.guilds = [['Outlaws', 'Evermoon'], ['Gone', 'Tauri'], ['Miracle', 'Tauri']];
  guilds.cos.runs = [
    [20, 1900000, 1791293804, 200, [], [[1, 0]], 1],
    [18, 1297289, 1791293904, 180, [], [[0, 0]], 0],
    [17, 1297289, 1791294004, 170, [], [[2, 0]], 2],
    [16, 1297289, 1791294104, 160, [], [[2, 0]], 2],
    [15, 1297289, 1791294204, 150, [], [[1, 0]]]
  ];

  async function open(url: string, data = guilds) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'mythic-plus', component: MythicPlusPageComponent }]),
        { provide: DataFileService, useValue: new FakeDataFiles(data.index, data) }
      ]
    });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(url, MythicPlusPageComponent);
    harness.detectChanges();
    return { harness, page, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
  }

  const ladder = (page: MythicPlusPageComponent) =>
    page.pagedGuilds().map(row => [row.rank, row.name, row.score]);
  const texts = (element: HTMLElement, selector: string) =>
    [...element.querySelectorAll(selector)].map(node => node.textContent?.trim());

  it('ranks the guilds by the score of their guild runs', async () => {
    const { page } = await open('/mythic-plus?view=guilds');

    expect(page.view()).toBe('guilds');
    expect(ladder(page)).toEqual([[1, 'Gone', 100], [2, 'Outlaws', 90], [3, 'Miracle', 85]]);
    expect([page.resultCount(), page.resultUnit()]).toEqual([3, 'guilds']);
  });

  it('orders by the highest timed key or the most guild runs, keeping the order in the address bar', async () => {
    const { page, location } = await open('/mythic-plus?view=guilds&sort=key');
    expect(ladder(page).map(([, name]) => name)).toEqual(['Outlaws', 'Miracle', 'Gone']);

    page.setGuildOrder('runs');
    expect(ladder(page).map(([, name]) => name)).toEqual(['Miracle', 'Gone', 'Outlaws']);
    expect(location.path()).toBe('/mythic-plus?view=guilds&sort=runs');

    page.setGuildOrder('score');
    expect(location.path()).toBe('/mythic-plus?view=guilds');
  });

  it('filters by realm and guild name', async () => {
    const { page, location } = await open('/mythic-plus?view=guilds&realm=tauri');
    expect(ladder(page)).toEqual([[1, 'Gone', 100], [2, 'Miracle', 85]]);

    page.onSearch({ target: { value: 'MIR' } } as unknown as Event);
    expect(ladder(page)).toEqual([[2, 'Miracle', 85]]);
    expect(location.path()).toBe('/mythic-plus?view=guilds&realm=tauri');
  });

  it('keeps the realm from Players and leaves the guild order behind on Runs', async () => {
    const { page, location } = await open('/mythic-plus?view=players&realm=evermoon&role=healer');

    page.setView('guilds');
    expect([ladder(page), location.path()]).toEqual([[[1, 'Outlaws', 90]], '/mythic-plus?view=guilds&realm=evermoon']);

    page.setGuildOrder('key');
    page.setView('runs');
    expect(location.path()).toBe('/mythic-plus');

    page.setView('guilds');
    expect(location.path()).toBe('/mythic-plus?view=guilds&sort=key&realm=evermoon');
  });

  it('shows Runs, Players and Guilds, the three orders, the realm and a guild search', async () => {
    const { element } = await open('/mythic-plus?view=guilds');

    expect(texts(element, '.toolbar-actions .view-switch button'))
      .toEqual(['Score', 'Highest key', 'Most runs', 'Runs', 'Players', 'Guilds']);
    expect([...element.querySelectorAll('#mythic-plus-filters [id$="Trigger"]')].map(node => node.id))
      .toEqual(['mythicPlusRealmTrigger']);
    expect(element.querySelector<HTMLInputElement>('.player-search input')?.placeholder).toBe('Search guild...');
    expect(texts(element, 'app-mythic-plus-guilds-list .guild-name')).toEqual(['Gone', 'Outlaws', 'Miracle']);
  });

  it('links a guild to its page only while its characters are on the leaderboard', async () => {
    const { element } = await open('/mythic-plus?view=guilds');

    expect([...element.querySelectorAll('app-mythic-plus-guilds-list .guild-name')].map(node => node.getAttribute('href')))
      .toEqual([null, '/mythic-plus/guild/evermoon/Outlaws', '/mythic-plus/guild/tauri/Miracle']);
  });

  it('hangs the nuts after the realm of deeznuts and of no other guild', async () => {
    const withDeeznuts = structuredClone(guilds);
    withDeeznuts.index.guilds = [['deeznuts', 'Evermoon'], ['Gone', 'Tauri'], ['Miracle', 'Tauri']];
    const { element } = await open('/mythic-plus?view=guilds', withDeeznuts);

    const cells = [...element.querySelectorAll('app-mythic-plus-guilds-list td.col-guild')];
    expect(cells.map(cell => [...cell.children].map(child => child.localName.startsWith('app-') ? child.localName : child.textContent?.trim())))
      .toEqual([['Gone', 'Tauri'], ['deeznuts', 'Evermoon', 'app-guild-badge'], ['Miracle', 'Tauri']]);
  });
});
