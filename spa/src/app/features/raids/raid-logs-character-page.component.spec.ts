import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, filter, firstValueFrom, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RaidBossFile, RaidBossLogEntry, RaidIndexLogEntry, RaidLogsIndexFile, RaidMemberEntry } from './raid-logs.types';
import { RaidLogsCharacterPageComponent } from './raid-logs-character-page.component';
import { DataFileService } from '../../core/data-file.service';
import { characterMatcher } from '../../core/page-links';

const indexFile: RaidLogsIndexFile = {
  version: 1,
  generatedAt: '2026-10-17T16:00:00Z',
  raid: { id: 1520, slug: 'emerald-nightmare', name: 'The Emerald Nightmare' },
  difficulties: [
    { id: 15, slug: 'heroic', name: 'Heroic', shortName: 'HC', kills: 1 },
    { id: 16, slug: 'mythic', name: 'Mythic', shortName: 'M', kills: 4 }
  ],
  bosses: [
    { id: 1853, slug: 'nythendra', name: 'Nythendra' },
    { id: 1873, slug: 'ilgynoth', name: "Il'gynoth, The Heart of Corruption" },
    { id: 1876, slug: 'elerethe-renferal', name: 'Elerethe Renferal' }
  ],
  specs: [
    { id: 63, class: 8, name: 'Fire', role: 'dps' },
    { id: 64, class: 8, name: 'Frost', role: 'dps' },
    { id: 65, class: 2, name: 'Holy', role: 'healer' },
    { id: 66, class: 2, name: 'Protection', role: 'tank' },
    { id: 70, class: 2, name: 'Retribution', role: 'dps' }
  ],
  guilds: [['Miracle', 'Evermoon', 1, 3676]],
  formerCharacters: [['Moved', 'Tauri', 2, [8]], ['Shifty', 'Tauri', 2, [8]]],
  logs: [
    ['Tauri', 10, 0, 16, 1_000, 100_000, 0, 1, 0, 0, 20],
    ['Tauri', 11, 0, 16, 2_000, 100_000, 0, 1, 0, 0, 20],
    ['Tauri', 12, 1, 16, 3_000, 100_000, 0, 1, 0, 0, 20],
    ['Tauri', 13, 2, 16, 4_000, 100_000, 0, 1, 0, 0, 20],
    ['Tauri', 20, 0, 15, 500, 100_000, 0, 1, 0, 0, 20]
  ],
  top: [],
  items: []
};

const [FROSTY, KAEL, RET, LIGHT, TANK, FORMER_SHIFTY, SHIFTY, FORMER_MOVED, MOVED] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

const member = (player: number, spec: number, dps: number, hps = 0, traits?: number): RaidMemberEntry =>
  traits === undefined
    ? [player, spec, 870, dps * 100, hps * 100, 0, 0, 0, 0, 0]
    : [player, spec, 870, dps * 100, hps * 100, 0, 0, 0, 0, 0, '', [], traits];

const log = (logId: number, killedAt: number, members: RaidMemberEntry[]): RaidBossLogEntry =>
  ['Tauri', logId, killedAt, 100_000, 0, 1, 0, 0, 0, members, []];

const bossFile = (boss: string, difficulty: string, logs: RaidBossLogEntry[]): RaidBossFile => ({
  version: 1,
  boss,
  difficulty,
  guilds: [['Miracle', 'Evermoon', 1, 3676]],
  players: [
    ['Frosty', 'Evermoon', 8, 10, 0, 'Miracle'],
    ['Kael', 'Tauri', 8, 1, 0, ''],
    ['Ret', 'Tauri', 2, 1, 0, ''],
    ['Light', 'Evermoon', 2, 10, 1, 'Miracle'],
    ['Tank', 'Tauri', 2, 1, 0, ''],
    ['Shifty', 'Tauri', 8, 1, 0, '', 1],
    ['Shifty', 'Tauri', 2, 1, 0, ''],
    ['Moved', 'Tauri', 8, 1, 0, '', 1],
    ['Moved', 'Tauri', 2, 1, 0, '']
  ],
  logs
});

const bossFiles: Record<string, RaidBossFile> = Object.fromEntries([
  bossFile('nythendra', 'mythic', [
    log(10, 1_000, [member(RET, 70, 1_000), member(FROSTY, 64, 800), member(KAEL, 63, 600), member(LIGHT, 65, 0, 500)]),
    log(11, 2_000, [member(KAEL, 63, 700), member(FROSTY, 63, 650), member(TANK, 66, 300)])
  ]),
  bossFile('ilgynoth', 'mythic', [log(12, 3_000, [
    member(KAEL, 63, 900), member(RET, 70, 1_200), member(FROSTY, 64, 450), member(SHIFTY, 65, 0, 100)
  ])]),
  bossFile('elerethe-renferal', 'mythic', [log(13, 4_000, [member(KAEL, 63, 500), member(FORMER_SHIFTY, 63, 100), member(FORMER_MOVED, 63, 100)])]),
  bossFile('nythendra', 'heroic', [log(20, 500, [member(FROSTY, 64, 400), member(KAEL, 63, 500), member(RET, 70, 300), member(MOVED, 70, 100)])])
].map(file => [`raid-log-data/${file.boss}-${file.difficulty}.json`, file]));

const steadyBossFiles: Record<string, RaidBossFile> = {
  ...bossFiles,
  'raid-log-data/nythendra-mythic.json': bossFile('nythendra', 'mythic', [
    log(10, 1_000, [member(KAEL, 63, 600)]),
    log(11, 2_000, [member(KAEL, 63, 700)]),
    log(14, 2_500, [member(KAEL, 63, 800)])
  ])
};

const tankBossFiles: Record<string, RaidBossFile> = {
  ...bossFiles,
  'raid-log-data/nythendra-mythic.json': bossFile('nythendra', 'mythic', [
    log(10, 1_000, [member(RET, 70, 1_000), member(FROSTY, 64, 800), member(KAEL, 63, 600), member(LIGHT, 65, 0, 500)]),
    log(11, 2_000, [member(KAEL, 63, 700), member(FROSTY, 63, 650), member(TANK, 66, 300), member(RET, 66, 450)])
  ])
};

class FakeDataFiles {
  constructor(private readonly index: RaidLogsIndexFile, private readonly files: Record<string, RaidBossFile>) {}

  fetchJson<T>(path: string): Observable<T> {
    if (path === 'raid-log-data/index.json') {
      return of(this.index as T);
    }
    const file = this.files[path];
    return file ? of(file as T) : throwError(() => new Error(`No ${path}`));
  }

  refresh(): void {}
}

@Component({ template: '' })
class ElsewhereComponent {}

async function open(url: string, index = indexFile, files = bossFiles) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { matcher: characterMatcher('raids'), component: RaidLogsCharacterPageComponent },
        { path: 'raid-logs/leaderboard', component: ElsewhereComponent }
      ]),
      provideLocationMocks(),
      { provide: DataFileService, useValue: new FakeDataFiles(index, files) }
    ]
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl(url, RaidLogsCharacterPageComponent);
  harness.detectChanges();
  return { harness, page, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
}

function rows(page: RaidLogsCharacterPageComponent) {
  return page.bossRows().map(row => [row.boss.shortName, row.relative, row.rank, row.ranked]);
}

function bossRows(element: HTMLElement) {
  return [...element.querySelectorAll('section[aria-labelledby="character-bosses-title"] tbody tr.boss-row')];
}

function cells(element: HTMLElement) {
  return bossRows(element)
    .map(row => [...row.querySelectorAll('td')].slice(0, 4).map(cell => cell.textContent?.replace(/\s+/g, ' ').trim()))
    .map(([boss, , relative, rank]) => [boss, relative, rank]);
}

function comparisonOptions(element: HTMLElement) {
  return [...element.querySelectorAll<HTMLButtonElement>('#raidCharacterCompareMenu .dropdown-option')];
}

function comparison(element: HTMLElement) {
  return {
    selected: element.querySelector('#raidCharacterCompareTrigger .trigger-current')?.textContent?.trim(),
    options: comparisonOptions(element).map(option => option.textContent?.trim())
  };
}

function compareWith(harness: RouterTestingHarness, element: HTMLElement, label: string) {
  comparisonOptions(element).find(option => option.textContent?.trim() === label)?.click();
  harness.detectChanges();
}

function logCell(element: HTMLElement, boss: number) {
  return bossRows(element)[boss]?.querySelector('td:last-child')?.textContent?.trim();
}

function recordChecks(element: HTMLElement) {
  return bossRows(element).map(row => {
    const check = row.querySelector('.record-cell .record-check')?.cloneNode(true) as HTMLElement | undefined;
    check?.querySelector('.record-date')?.remove();
    return check?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  });
}

function toggles(element: HTMLElement) {
  return bossRows(element).map(row => row.querySelector('button.detail-toggle')?.getAttribute('aria-expanded') ?? null);
}

function toggleBoss(harness: RouterTestingHarness, element: HTMLElement, boss: number) {
  bossRows(element)[boss].querySelector<HTMLButtonElement>('button.detail-toggle')?.click();
  harness.detectChanges();
}

function clickRow(harness: RouterTestingHarness, element: HTMLElement, boss: number, cell: number) {
  bossRows(element)[boss].querySelectorAll<HTMLElement>('td')[cell].click();
  harness.detectChanges();
}

function openDetail(element: HTMLElement) {
  const detail = element.querySelector<HTMLElement>('section[aria-labelledby="character-bosses-title"] tr.boss-detail');
  return detail && {
    boss: detail.dataset['boss'],
    logs: [...detail.querySelectorAll('a.kill')].map(link => link.getAttribute('href')),
    sentence: detail.querySelector('.record-sentence')?.textContent?.replace(/\s+/g, ' ').trim(),
    facts: detail.querySelector('.detail-facts')?.textContent?.replace(/\s+/g, ' ').trim(),
    prediction: detail.querySelector('.prediction-note')?.textContent?.replace(/\s+/g, ' ').trim()
  };
}

function predictionToggle(element: HTMLElement) {
  return element.querySelector<HTMLButtonElement>('.prediction-switch button');
}

function recordHeading(element: HTMLElement) {
  return element.querySelectorAll('.bosses-table thead th')[5]?.textContent?.trim();
}

function predictedRows(element: HTMLElement) {
  return bossRows(element).map(row => !!row.querySelector('.progress-cell .prediction'));
}

function bossHref(element: HTMLElement) {
  return element.querySelector('a.boss-cell')?.getAttribute('href');
}

function classButtons(element: HTMLElement) {
  return [...element.querySelectorAll<HTMLButtonElement>('.class-switch button')];
}

function kills(page: RaidLogsCharacterPageComponent) {
  return page.appearances().map(({ kill, member }) => [kill.logId, member.spec?.name]);
}

function summaryTile(element: HTMLElement, label: string) {
  const tile = [...element.querySelectorAll('.summary > div')].find(div => div.querySelector('dt')?.textContent === label);
  return {
    value: tile?.querySelector('dd')?.firstChild?.textContent,
    note: tile?.querySelector('.summary-note')?.textContent
  };
}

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

describe('RaidLogsCharacterPageComponent bosses', () => {
  it('lists the bosses in the order raiders kill them, each with its own kills', async () => {
    const { page } = await open('/kael-tauri/raids');

    expect(page.bossRows().map(row => [row.boss.shortName, row.kills, row.value])).toEqual([
      ['Nythendra', 2, 700], ['Elerethe', 1, 500], ["Il'gynoth", 1, 900]
    ]);
  });
});

describe('RaidLogsCharacterPageComponent with an invalid log', () => {
  const flagged: RaidLogsIndexFile = { ...indexFile, invalidLogs: [['Tauri', 11, 'Invalid log, bug abusing']] };


  it('shows no profile tabs', async () => {
    const { element } = await open('/kael-tauri/raids', flagged);

    expect(element.querySelector('app-character-tabs')).toBeNull();
  });

  it('leaves the invalid kill out of the scores and ranks', async () => {
    const { page } = await open('/kael-tauri/raids', flagged);

    expect(kills(page)).toEqual([[10, 'Fire'], [12, 'Fire'], [13, 'Fire']]);
    expect(page.bossRows().map(row => [row.boss.shortName, row.kills, row.value])).toEqual([
      ['Nythendra', 1, 600], ['Elerethe', 1, 500], ["Il'gynoth", 1, 900]
    ]);
  });

  it('leaves the invalid kill out of the kill history', async () => {
    const { page, element } = await open('/kael-tauri/raids', flagged);

    expect(page.history().weeks.flatMap(week => week.kills).map(({ kill }) => kill.logId)).toEqual([13, 12, 10]);
    expect(element.querySelectorAll('section[aria-labelledby="character-history-title"] tbody tr')).toHaveLength(3);
  });

  it("leaves the invalid kill out of the boss's kills, as if it never happened", async () => {
    const { harness, element } = await open('/kael-tauri/raids', flagged);

    expect(recordChecks(element)).toEqual(['First kill', 'First kill', 'First kill']);
    toggleBoss(harness, element, 0);
    expect(openDetail(element)).toMatchObject({ logs: ['/raid-logs/log/tauri/10'] });
    expect(openDetail(element)?.facts).toMatch(/^1 kill ·/);
  });
});

describe('RaidLogsCharacterPageComponent kill history', () => {
  const seconds = (at: string, minutes = 0) => Date.parse(at) / 1000 + minutes * 60;
  const indexLog = (logId: number, boss: number, difficulty: number, killedAt: number): RaidIndexLogEntry =>
    ['Tauri', logId, boss, difficulty, killedAt, 100_000, 0, 1, 0, 0, 20];
  const kaelKill = (logId: number, killedAt: number) => log(logId, killedAt, [member(KAEL, 63, 600)]);
  const thisWeek = [[100, 0, seconds('2026-10-28T19:00:00Z')], [101, 1, seconds('2026-10-28T19:30:00Z')], [102, 2, seconds('2026-10-28T20:00:00Z')]];
  const nythendraKills = [
    ...Array.from({ length: 20 }, (_, index) => [200 + index, seconds('2026-10-22T19:00:00Z', index)]),
    ...Array.from({ length: 10 }, (_, index) => [300 + index, seconds('2026-10-08T19:00:00Z', index)])
  ];
  const heroicKill = seconds('2026-10-27T19:00:00Z');

  const historyIndex: RaidLogsIndexFile = {
    ...indexFile,
    difficulties: [
      { id: 15, slug: 'heroic', name: 'Heroic', shortName: 'HC', kills: 1 },
      { id: 16, slug: 'mythic', name: 'Mythic', shortName: 'M', kills: 33 }
    ],
    logs: [
      ...thisWeek.map(([logId, boss, killedAt]) => indexLog(logId, boss, 16, killedAt)),
      ...nythendraKills.map(([logId, killedAt]) => indexLog(logId, 0, 16, killedAt)),
      indexLog(400, 0, 15, heroicKill)
    ],
    clears: [['Tauri', 16, 'Evermoon', [100, 1, 1]]]
  };

  const historyFiles: Record<string, RaidBossFile> = Object.fromEntries([
    bossFile('nythendra', 'mythic', [kaelKill(100, thisWeek[0][2]), ...nythendraKills.map(([logId, killedAt]) => kaelKill(logId, killedAt))]),
    bossFile('ilgynoth', 'mythic', [kaelKill(101, thisWeek[1][2])]),
    bossFile('elerethe-renferal', 'mythic', [kaelKill(102, thisWeek[2][2])]),
    bossFile('nythendra', 'heroic', [kaelKill(400, heroicKill)])
  ].map(file => [`raid-log-data/${file.boss}-${file.difficulty}.json`, file]));

  const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim();

  async function openHistory(url: string) {
    const opened = await open(url, historyIndex, historyFiles);
    const section = opened.element.querySelector<HTMLElement>('[aria-labelledby="character-history-title"]')!;
    section.scrollIntoView = vi.fn();
    return { ...opened, section };
  }

  function weeks(element: HTMLElement) {
    return [...element.querySelectorAll('[aria-labelledby="character-history-title"] .week')].map(week => [
      text(week.querySelector('h3')),
      text(week.querySelector('.week-stats')),
      week.querySelectorAll('tbody tr').length
    ]);
  }

  function click(harness: RouterTestingHarness, element: HTMLElement, label: string) {
    [...element.querySelectorAll<HTMLButtonElement>('button')].find(found => text(found) === label)?.click();
    harness.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-29T12:00:00Z'));
  });

  afterEach(() => vi.useRealTimers());

  it("lists the character's kills by raid week, each with its kills, bosses and full clear", async () => {
    const { element } = await openHistory('/kael-tauri/raids?difficulty=mythic');

    expect(weeks(element)).toEqual([
      ['This week · 28 Oct – 4 Nov', '3 kills · 3/3 bosses · Full clear 1:01:40', 3],
      ['Last week · 21 Oct – 28 Oct', '20 kills · 1/3 bosses', 20]
    ]);
    expect(element.querySelector('.week-stats a')?.getAttribute('href')).toBe('/raid-logs/log/tauri/102');
    expect(text(element.querySelector('.pager-status'))).toBe('Page 1 of 2 · 33 kills');
  });

  it('opens the page in the URL and writes the page the pager turns to', async () => {
    const { harness, element, section, location } = await openHistory('/kael-tauri/raids?difficulty=mythic&page=2');
    expect(weeks(element)).toEqual([['7 Oct – 14 Oct', '10 kills · 1/3 bosses', 10]]);

    click(harness, element, '« First');
    expect(location.path()).toBe('/kael-tauri/raids?difficulty=mythic');
    expect(section.scrollIntoView).toHaveBeenCalledOnce();
    expect(weeks(element).map(([heading]) => heading)).toEqual(['This week · 28 Oct – 4 Nov', 'Last week · 21 Oct – 28 Oct']);

    click(harness, element, 'Next ›');
    expect(location.path()).toBe('/kael-tauri/raids?difficulty=mythic&page=2');
  });

  it('keeps the page through Damage and Healing, and goes back to the first page on another difficulty', async () => {
    const { harness, element, location } = await openHistory('/kael-tauri/raids?difficulty=mythic&page=2');

    click(harness, element, 'Healing');
    expect(location.path()).toBe('/kael-tauri/raids?difficulty=mythic&metric=hps&page=2');

    click(harness, element, 'Heroic');
    expect(location.path()).toBe('/kael-tauri/raids?difficulty=heroic&metric=hps');
    expect(weeks(element)).toEqual([['Last week · 21 Oct – 28 Oct', '1 kill · 1/3 bosses', 1]]);
    expect(element.querySelector('app-pager')).toBeNull();
  });
});

describe('RaidLogsCharacterPageComponent artifact traits', () => {
  const traitFiles: Record<string, RaidBossFile> = {
    ...bossFiles,
    'raid-log-data/nythendra-mythic.json': bossFile('nythendra', 'mythic', [
      log(10, 1_000, [member(KAEL, 63, 600)]),
      log(11, 2_000, [member(KAEL, 63, 700, 0, 34)]),
      log(14, 2_500, [member(KAEL, 63, 800, 0, 41)])
    ]),
    'raid-log-data/elerethe-renferal-mythic.json': bossFile('elerethe-renferal', 'mythic', [
      log(13, 4_000, [member(KAEL, 63, 500, 0, 43)])
    ])
  };

  const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();

  function tooltipLines(element: HTMLElement) {
    return [...element.querySelectorAll('tr.boss-detail a.kill .tooltip > span')].map(text).filter(line => line?.includes('item level'));
  }

  function historyColumn(element: HTMLElement, heading: string) {
    const table = element.querySelector('[aria-labelledby="character-history-title"] table.kill-table')!;
    const column = [...table.querySelectorAll('thead th')].map(text).indexOf(heading);
    return [...element.querySelectorAll('[aria-labelledby="character-history-title"] table.kill-table tbody tr')]
      .map(row => text(row.querySelectorAll('td')[column]));
  }

  it('shows the traits of the latest kill in a tile', async () => {
    const { element } = await open('/kael-tauri/raids', indexFile, traitFiles);

    expect(summaryTile(element, 'Traits')).toEqual({ value: '43', note: 'At the latest kill' });
  });

  it('shows a dash in the tile when the latest kill has no traits', async () => {
    const { element } = await open('/kael-tauri/raids');

    expect(summaryTile(element, 'Traits')).toEqual({ value: '–', note: 'At the latest kill' });
  });

  it("shows under a boss how the traits grew from its first kill with traits to its last", async () => {
    const { harness, element } = await open('/kael-tauri/raids', indexFile, traitFiles);

    toggleBoss(harness, element, 0);
    expect(openDetail(element)?.facts).toContain('item level 870 · traits 34 → 41 · Best log');
  });

  it('leaves the traits out under a boss none of whose kills has them', async () => {
    const { harness, element } = await open('/kael-tauri/raids');

    toggleBoss(harness, element, 0);
    expect(openDetail(element)?.facts).not.toContain('traits');
  });

  it("shows each kill's traits in the chart's tooltip, where the kill has them", async () => {
    const { harness, element } = await open('/kael-tauri/raids', indexFile, traitFiles);

    toggleBoss(harness, element, 0);
    expect(tooltipLines(element)).toEqual(['Fire · item level 870', 'Fire · item level 870 · 34 traits', 'Fire · item level 870 · 41 traits']);
  });

  it('shows the traits of each kill in the Kill history, and a dash where the kill has none', async () => {
    const { element } = await open('/kael-tauri/raids', indexFile, traitFiles);

    expect([...element.querySelectorAll('[aria-labelledby="character-history-title"] table.kill-table thead th')].map(text))
      .toEqual(['Boss', 'Guild', 'Spec', 'Traits', 'DPS', 'HPS', 'Time', 'Date']);
    expect(historyColumn(element, 'Traits')).toEqual(['43', '–', '41', '34', '–']);
  });
});

describe('RaidLogsCharacterPageComponent boss progress', () => {
  it("compares each boss's latest kill with the best kill before it", async () => {
    const { element } = await open('/kael-tauri/raids');

    expect(recordChecks(element)).toEqual(['▲ 17%', 'First kill', 'First kill']);
  });

  it('shows how far under the PR a lower latest kill landed', async () => {
    const { element } = await open('/frosty-evermoon/raids');

    expect(recordChecks(element)).toEqual(['▼ 19%', '', 'First kill']);
  });

  it('opens no boss until one is picked, its chart linking every kill to its log', async () => {
    const { harness, element } = await open('/frosty-evermoon/raids');

    expect(toggles(element)).toEqual(['false', null, 'false']);
    expect(openDetail(element)).toBeNull();

    toggleBoss(harness, element, 2);
    expect(openDetail(element)).toMatchObject({ boss: 'ilgynoth', logs: ['/raid-logs/log/tauri/12'] });
  });

  it('opens one boss at a time with its button, and closes it again', async () => {
    const { harness, element } = await open('/kael-tauri/raids');

    toggleBoss(harness, element, 0);
    expect(toggles(element)).toEqual(['true', 'false', 'false']);
    expect(openDetail(element)).toMatchObject({ boss: 'nythendra', logs: ['/raid-logs/log/tauri/10', '/raid-logs/log/tauri/11'] });
    expect(openDetail(element)?.sentence).toContain('700, 17% over the old PR of 600');

    toggleBoss(harness, element, 0);
    expect(toggles(element)).toEqual(['false', 'false', 'false']);
    expect(openDetail(element)).toBeNull();
  });

  it('opens and closes a boss from a click anywhere on its row', async () => {
    const { harness, element } = await open('/kael-tauri/raids');

    clickRow(harness, element, 1, 1);
    expect(toggles(element)).toEqual(['false', 'true', 'false']);

    clickRow(harness, element, 0, 4);
    expect(toggles(element)).toEqual(['true', 'false', 'false']);

    clickRow(harness, element, 0, 2);
    expect(toggles(element)).toEqual(['false', 'false', 'false']);
  });

  it('leaves a boss row nobody killed closed when clicked', async () => {
    const { harness, element } = await open('/frosty-evermoon/raids');

    clickRow(harness, element, 1, 1);
    expect(toggles(element)[1]).toBeNull();
    expect(openDetail(element)).toBeNull();
  });

  it('compares only the kills played as the spec picked to compare with', async () => {
    const { harness, element } = await open('/frosty-evermoon/raids?compare=class&spec=63');

    expect(recordChecks(element)).toEqual(['First kill', '', '']);
    toggleBoss(harness, element, 0);
    expect(openDetail(element)).toMatchObject({ boss: 'nythendra', logs: ['/raid-logs/log/tauri/11'] });
  });
});

describe('RaidLogsCharacterPageComponent prediction', () => {
  it('predicts nothing until Prediction is switched on, then keeps it in the URL', async () => {
    const { harness, element, location } = await open('/kael-tauri/raids', indexFile, steadyBossFiles);
    expect(predictionToggle(element)?.getAttribute('aria-pressed')).toBe('false');
    expect(predictedRows(element)).toEqual([false, false, false]);

    predictionToggle(element)?.click();
    harness.detectChanges();
    expect(predictionToggle(element)?.getAttribute('aria-pressed')).toBe('true');
    expect(location.path()).toBe('/kael-tauri/raids?predict=1');
    expect(predictedRows(element)).toEqual([true, false, false]);

    predictionToggle(element)?.click();
    harness.detectChanges();
    expect(location.path()).toBe('/kael-tauri/raids');
    expect(predictedRows(element)).toEqual([false, false, false]);
  });

  it('opens on ?predict=1 and tells the predicted next kill under an open boss', async () => {
    const { harness, element, location } = await open('/kael-tauri/raids?predict=1', indexFile, steadyBossFiles);
    expect(predictionToggle(element)?.getAttribute('aria-pressed')).toBe('true');

    toggleBoss(harness, element, 0);
    expect(openDetail(element)?.prediction).toBe('Predicted next kill: ≈900, on the trend of the last 3 kills.');

    toggleBoss(harness, element, 1);
    expect(openDetail(element)?.prediction).toBeUndefined();
    expect(location.path()).toBe('/kael-tauri/raids?predict=1');
  });

  it('leaves the Latest vs PR column as it is', async () => {
    const { harness, element } = await open('/kael-tauri/raids', indexFile, steadyBossFiles);
    const before = bossRows(element).map(row => row.querySelector('.record-cell')?.textContent?.replace(/\s+/g, ' ').trim());

    predictionToggle(element)?.click();
    harness.detectChanges();
    expect(recordHeading(element)).toBe('Latest vs PR');
    expect(bossRows(element).map(row => row.querySelector('.record-cell')?.textContent?.replace(/\s+/g, ' ').trim())).toEqual(before);
    expect(bossRows(element)[0].querySelector('.record-cell .record-date')).not.toBeNull();
  });
});

describe('RaidLogsCharacterPageComponent with a former character of the name', () => {

  it('shows only the kills of the class the name has now', async () => {
    const { page } = await open('/shifty-tauri/raids');

    expect(page.character()?.classId).toBe(2);
    expect(kills(page)).toEqual([[12, 'Holy']]);
    expect(page.bossRows().map(row => [row.boss.shortName, row.kills])).toEqual([['Nythendra', 0], ['Elerethe', 0], ["Il'gynoth", 1]]);
  });

  it('moves on to a difficulty where the name has kills as its current class', async () => {
    const { page } = await open('/moved-tauri/raids');

    expect(page.loaded()?.difficulty.slug).toBe('heroic');
    expect(kills(page)).toEqual([[20, 'Retribution']]);
  });

  it('switches to the earlier character and back, keeping it in the URL', async () => {
    const { page, harness, element, location } = await open('/shifty-tauri/raids');
    expect(classButtons(element).map(button => [button.textContent?.replace(/\s+/g, ' ').trim(), button.getAttribute('aria-pressed')]))
      .toEqual([['Paladin', 'true'], ['Mage · earlier', 'false']]);
    expect(element.querySelector('.character-meta a')?.textContent).toContain('Armory');

    classButtons(element)[1].click();
    harness.detectChanges();

    expect(location.path()).toBe('/shifty-tauri/raids?class=8');
    expect(page.character()?.classId).toBe(8);
    expect(kills(page)).toEqual([[13, 'Fire']]);
    expect(rows(page)[1]).toEqual(['Elerethe', 100 / 500, undefined, 0]);
    expect(summaryTile(element, 'DPS score')).toEqual({ value: '–', note: 'Earlier character, not ranked' });
    expect(summaryTile(element, 'Best damage rank')).toEqual({ value: '–', note: 'Earlier character, not ranked' });
    expect(element.querySelector('.character-meta a')).toBeNull();
    expect(classButtons(element).map(button => button.getAttribute('aria-pressed'))).toEqual(['false', 'true']);

    classButtons(element)[0].click();
    harness.detectChanges();
    expect(location.path()).toBe('/shifty-tauri/raids');
    expect(kills(page)).toEqual([[12, 'Holy']]);
  });

  it('opens the earlier character on the first difficulty it has kills on', async () => {
    const { page, harness, element, location } = await open('/moved-tauri/raids?difficulty=heroic');

    classButtons(element)[1].click();
    harness.detectChanges();

    expect(page.loaded()?.difficulty.slug).toBe('mythic');
    expect(location.path()).toBe('/moved-tauri/raids?difficulty=mythic&class=8');
    expect(kills(page)).toEqual([[13, 'Fire']]);
  });

  it('opens on ?class=', async () => {
    const { page } = await open('/moved-tauri/raids?class=8');
    expect(kills(page)).toEqual([[13, 'Fire']]);
  });

  it('shows the current character for a ?class= the name never had', async () => {
    const { page } = await open('/moved-tauri/raids?class=5');
    expect(page.formerClass()).toBeUndefined();
    expect(kills(page)).toEqual([[20, 'Retribution']]);
  });

  it('has no class switch for a name with one character', async () => {
    const { element } = await open('/frosty-evermoon/raids');
    expect(classButtons(element)).toEqual([]);
  });
});

describe('RaidLogsCharacterPageComponent leaderboard score', () => {
  function metricTabs(element: HTMLElement) {
    return [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  }

  it("shows a tank's score from the Tank list on Damage, and the Healer list on Healing", async () => {
    const { harness, element } = await open('/tank-tauri/raids');

    expect(summaryTile(element, 'Tank score')).toEqual({ value: '6,969', note: '#1 of 1 on the leaderboard' });

    metricTabs(element)[1].click();
    harness.detectChanges();
    expect(summaryTile(element, 'Healer score')).toEqual({ value: '–', note: 'No ranked kill' });
  });

  it("shows a healer's score from the Healer list, and a damage dealer's from the DPS list", async () => {
    const { harness, element } = await open('/light-evermoon/raids');

    expect(summaryTile(element, 'Healer score')).toEqual({ value: '3,484', note: '#1 of 2 on the leaderboard' });

    metricTabs(element)[0].click();
    harness.detectChanges();
    expect(summaryTile(element, 'DPS score')).toEqual({ value: '–', note: 'No ranked kill' });
  });
});

describe('RaidLogsCharacterPageComponent comparison', () => {
  it('compares with all players by default, as the score does', async () => {
    const { page, element } = await open('/frosty-evermoon/raids');

    expect(page.comparison()).toBe('all');
    expect(comparison(element)).toEqual({ selected: 'All players', options: ['All players', 'All Mages', 'Fire', 'Frost'] });
    expect(rows(page)).toEqual([
      ['Nythendra', .8, 2, 4],
      ['Elerethe', 0, undefined, 0],
      ["Il'gynoth", .375, 3, 3]
    ]);
    expect(page.bossRows().map(row => row.relative)).toEqual(
      page.bossRows().map(row => page.score()?.bosses.find(entry => entry.boss === row.boss)?.relative));
    expect(cells(element)).toEqual([['Nythendra', '80%', '#2 / 4'], ['Elerethe', '', ''], ["Il'gynoth", '37%', '#3 / 3']]);

    expect(summaryTile(element, 'DPS score')).toEqual({ value: '4,094', note: '#3 of 3 on the leaderboard' });
    expect(summaryTile(element, 'Best damage rank')).toEqual({ value: '#2', note: 'Nythendra, of 4' });
    expect(element.querySelector('.bosses-table th[title]')?.getAttribute('title')).toBe('The best kill against the best anyone did on the boss');
    expect(element.querySelector('.list-note')).toBeNull();
  });

  it('compares with the same class when picked, keeping the all-player score', async () => {
    const { page, harness, element, location } = await open('/frosty-evermoon/raids');

    compareWith(harness, element, 'All Mages');

    expect(page.comparison()).toBe('class');
    expect(location.path()).toBe('/frosty-evermoon/raids?compare=class');
    expect(comparison(element).selected).toBe('All Mages');
    expect(rows(page)).toEqual([
      ['Nythendra', 1, 1, 2],
      ['Elerethe', 0, undefined, 0],
      ["Il'gynoth", .5, 2, 2]
    ]);
    expect(cells(element)).toEqual([['Nythendra', '100%', '#1 / 2'], ['Elerethe', '', ''], ["Il'gynoth", '50%', '#2 / 2']]);

    expect(summaryTile(element, 'DPS score')).toEqual({ value: '4,094', note: '#3 of 3 among all players' });
    expect(summaryTile(element, 'Best damage rank')).toEqual({ value: '#1', note: 'Nythendra, of 2 Mages' });
    expect([...element.querySelectorAll('.bosses-table th[title]')].map(th => th.getAttribute('title'))).toEqual([
      'The best kill against the best any Mage did on the boss',
      "Among every Mage's best kill of the boss"
    ]);
    expect(element.querySelector('.list-note')).toBeNull();
    expect(bossHref(element)).toBe('/raid-logs/boss/nythendra?difficulty=mythic&tab=dps&class=8');

    compareWith(harness, element, 'All players');
    expect(page.comparison()).toBe('all');
    expect(location.path()).toBe('/frosty-evermoon/raids');
    expect(rows(page)[0]).toEqual(['Nythendra', .8, 2, 4]);
  });

  it('opens on ?compare=class and keeps it through difficulty and Damage/Healing changes', async () => {
    const { page, harness, element, location } = await open('/frosty-evermoon/raids?compare=class');

    expect(page.comparison()).toBe('class');
    expect(rows(page)[0]).toEqual(['Nythendra', 1, 1, 2]);

    page.setDifficulty('heroic');
    harness.detectChanges();
    expect(location.path()).toBe('/frosty-evermoon/raids?difficulty=heroic&compare=class');
    expect(rows(page)[0]).toEqual(['Nythendra', .8, 2, 2]);

    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')][1].click();
    harness.detectChanges();
    expect(location.path()).toBe('/frosty-evermoon/raids?difficulty=heroic&metric=hps&compare=class');
    expect(page.comparison()).toBe('class');
    expect(rows(page)[0]).toEqual(['Nythendra', 0, undefined, 0]);
  });

  it('comes back to the same class from another page', async () => {
    const { harness, element, location } = await open('/frosty-evermoon/raids');
    compareWith(harness, element, 'All Mages');

    await harness.navigateByUrl('/raid-logs/leaderboard', ElsewhereComponent);
    const router = TestBed.inject(Router);
    router.setUpLocationChangeListener();
    const navigated = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
    location.back();
    await navigated;
    harness.detectChanges();

    const page = harness.routeDebugElement?.componentInstance as RaidLogsCharacterPageComponent;
    expect(page).toBeInstanceOf(RaidLogsCharacterPageComponent);
    expect(location.path()).toBe('/frosty-evermoon/raids?compare=class');
    expect(page.comparison()).toBe('class');
    expect(rows(page)[0]).toEqual(['Nythendra', 1, 1, 2]);
  });

  it('compares with all players for a ?compare= it does not know', async () => {
    const { page } = await open('/frosty-evermoon/raids?compare=guild');

    expect(page.comparison()).toBe('all');
    expect(rows(page)[2]).toEqual(["Il'gynoth", .375, 3, 3]);
  });
});

describe('RaidLogsCharacterPageComponent tank comparison', () => {
  it('offers All Tanks on Damage to a class with a tank spec', async () => {
    const { element } = await open('/ret-tauri/raids', indexFile, tankBossFiles);

    expect(comparison(element).options).toEqual(['All players', 'All Tanks', 'All Paladins', 'Protection', 'Retribution']);
  });

  it('compares with all players on ?compare=tank for a class without a tank spec', async () => {
    const { page, element } = await open('/frosty-evermoon/raids?compare=tank', indexFile, tankBossFiles);

    expect(comparison(element)).toEqual({ selected: 'All players', options: ['All players', 'All Mages', 'Fire', 'Frost'] });
    expect(rows(page)[0]).toEqual(['Nythendra', .8, 2, 4]);
  });

  it("compares with every tank's best kill, on the character's kills as a tank", async () => {
    const { page, harness, element, location } = await open('/ret-tauri/raids', indexFile, tankBossFiles);

    compareWith(harness, element, 'All Tanks');

    expect(page.comparison()).toBe('tank');
    expect(location.path()).toBe('/ret-tauri/raids?compare=tank');
    expect(comparison(element).selected).toBe('All Tanks');
    expect(rows(page)).toEqual([
      ['Nythendra', 1, 1, 2],
      ['Elerethe', 0, undefined, 0],
      ["Il'gynoth", 0, undefined, 0]
    ]);
    expect(page.bossRows()[0].best?.kill.logId).toBe(11);
    expect([logCell(element, 1), logCell(element, 2)]).toEqual(['Not killed', 'Not as Tank']);

    expect(summaryTile(element, 'Best damage rank')).toEqual({ value: '#1', note: 'Nythendra, of 2 Tanks' });
    expect([...element.querySelectorAll('.bosses-table th[title]')].map(th => th.getAttribute('title'))).toEqual([
      'The best kill against the best any Tank did on the boss',
      "Among every Tank's best kill of the boss"
    ]);
    expect(page.referenceLabel()).toBe('#1 Tank');
    expect(bossHref(element)).toBe('/raid-logs/boss/nythendra?difficulty=mythic&tab=dps&role=tank');

    compareWith(harness, element, 'All players');
    expect(page.comparison()).toBe('all');
    expect(location.path()).toBe('/ret-tauri/raids');
  });

  it("ranks a tank among the tanks, keeping the Tank score's tile", async () => {
    const { page, element } = await open('/tank-tauri/raids?compare=tank', indexFile, tankBossFiles);

    expect(comparison(element).selected).toBe('All Tanks');
    expect(rows(page)[0]).toEqual(['Nythendra', 300 / 450, 2, 2]);
    expect(summaryTile(element, 'Tank score').note).toBe('#2 of 2 on the leaderboard');
  });

  it('drops All Tanks on switching to Healing, which ranks tanks with the healers', async () => {
    const { page, harness, element, location } = await open('/ret-tauri/raids?compare=tank', indexFile, tankBossFiles);

    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')][1].click();
    harness.detectChanges();
    expect(location.path()).toBe('/ret-tauri/raids?metric=hps');
    expect(comparison(element)).toEqual({ selected: 'All players', options: ['All players', 'All Paladins', 'Holy', 'Protection'] });
    expect(page.comparison()).toBe('all');
  });
});

describe('RaidLogsCharacterPageComponent spec comparison', () => {
  it("compares with one spec of the class, on the character's kills as that spec", async () => {
    const { page, harness, element, location } = await open('/frosty-evermoon/raids');

    compareWith(harness, element, 'Fire');

    expect(location.path()).toBe('/frosty-evermoon/raids?compare=class&spec=63');
    expect(comparison(element).selected).toBe('Fire');
    expect(rows(page)).toEqual([
      ['Nythendra', 650 / 700, 2, 2],
      ['Elerethe', 0, undefined, 0],
      ["Il'gynoth", 0, undefined, 0]
    ]);
    expect(page.bossRows()[0].best?.kill.logId).toBe(11);
    expect(cells(element)).toEqual([['Nythendra', '92%', '#2 / 2'], ['Elerethe', '', ''], ["Il'gynoth", '', '']]);
    expect([logCell(element, 1), logCell(element, 2)]).toEqual(['Not killed', 'Not as Fire']);

    expect(summaryTile(element, 'DPS score')).toEqual({ value: '4,094', note: '#3 of 3 among all players' });
    expect(summaryTile(element, 'Best damage rank')).toEqual({ value: '#2', note: 'Nythendra, of 2 Fire Mages' });
    expect([...element.querySelectorAll('.bosses-table th[title]')].map(th => th.getAttribute('title'))).toEqual([
      'The best kill against the best any Fire Mage did on the boss',
      "Among every Fire Mage's best kill of the boss"
    ]);
    expect(element.querySelector('.list-note')).toBeNull();
    expect(bossHref(element)).toBe('/raid-logs/boss/nythendra?difficulty=mythic&tab=dps&class=8&spec=63');

    compareWith(harness, element, 'Frost');
    expect(location.path()).toBe('/frosty-evermoon/raids?compare=class&spec=64');
    expect(rows(page)).toEqual([['Nythendra', 1, 1, 1], ['Elerethe', 0, undefined, 0], ["Il'gynoth", 1, 1, 1]]);
    expect(page.bossRows()[0].best?.kill.logId).toBe(10);

    compareWith(harness, element, 'All Mages');
    expect(location.path()).toBe('/frosty-evermoon/raids?compare=class');
    expect(rows(page)[0]).toEqual(['Nythendra', 1, 1, 2]);
  });

  it('lists the specs the metric ranks, and drops a picked spec the other metric does not rank', async () => {
    const { page, harness, element, location } = await open('/ret-tauri/raids?compare=class&spec=70');

    expect(page.comparedSpec()?.name).toBe('Retribution');
    expect(comparison(element)).toEqual({ selected: 'Retribution', options: ['All players', 'All Tanks', 'All Paladins', 'Protection', 'Retribution'] });
    expect(rows(page)[0]).toEqual(['Nythendra', 1, 1, 1]);

    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')][1].click();
    harness.detectChanges();
    expect(location.path()).toBe('/ret-tauri/raids?metric=hps&compare=class');
    expect(comparison(element)).toEqual({ selected: 'All Paladins', options: ['All players', 'All Paladins', 'Holy', 'Protection'] });

    [...element.querySelectorAll<HTMLButtonElement>('[role="tab"]')][0].click();
    harness.detectChanges();
    expect(location.path()).toBe('/ret-tauri/raids?metric=dps&compare=class');
    expect(page.comparedSpec()).toBeUndefined();
  });

  it('compares with the whole class for a ?spec= of another class', async () => {
    const { page, element } = await open('/frosty-evermoon/raids?compare=class&spec=65');

    expect(page.comparedSpec()).toBeUndefined();
    expect(comparison(element).selected).toBe('All Mages');
    expect(rows(page)[0]).toEqual(['Nythendra', 1, 1, 2]);
  });

  it('compares with all players for a ?spec= without ?compare=class', async () => {
    const { page, element } = await open('/frosty-evermoon/raids?spec=64');

    expect(page.comparedSpec()).toBeUndefined();
    expect(comparison(element).selected).toBe('All players');
    expect(rows(page)[0]).toEqual(['Nythendra', .8, 2, 4]);
  });

  it('forgets the spec when switching to an earlier character with the name', async () => {
    const { page, harness, element, location } = await open('/shifty-tauri/raids?compare=class&spec=65');
    expect(page.comparedSpec()?.name).toBe('Holy');

    classButtons(element)[1].click();
    harness.detectChanges();

    expect(location.path()).toBe('/shifty-tauri/raids?compare=class&class=8');
    expect(page.comparedSpec()).toBeUndefined();
    expect(comparison(element).selected).toBe('All Mages');
  });
});
