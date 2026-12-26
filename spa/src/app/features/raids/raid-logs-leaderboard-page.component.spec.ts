import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RaidBossFile, RaidLogsIndexFile, RaidMemberEntry } from './raid-logs.types';
import { RaidLogsLeaderboardPageComponent } from './raid-logs-leaderboard-page.component';
import { DataFileService } from '../../core/data-file.service';

const indexFile: RaidLogsIndexFile = {
  version: 2,
  generatedAt: '2026-10-22T22:00:00Z',
  previousGeneratedAt: '2026-10-21T22:00:00Z',
  raid: { id: 1520, slug: 'emerald-nightmare', name: 'The Emerald Nightmare' },
  difficulties: [{ id: 16, slug: 'mythic', name: 'Mythic', shortName: 'M', kills: 2 }],
  bosses: [
    { id: 1853, slug: 'nythendra', name: 'Nythendra' },
    { id: 1873, slug: 'ilgynoth', name: "Il'gynoth, The Heart of Corruption" }
  ],
  specs: [
    { id: 63, class: 8, name: 'Fire', role: 'dps' },
    { id: 64, class: 8, name: 'Frost', role: 'dps' }
  ],
  guilds: [['Miracle', 'Evermoon', 1, 3676]],
  logs: [
    ['Tauri', 10, 0, 16, 1_000, 100_000, 0, 1, 0, 0, 20],
    ['Tauri', 11, 0, 16, 2_000, 100_000, 0, 1, 0, 0, 20]
  ],
  newLogs: [['Tauri', 11]],
  top: [],
  items: []
};

function member(player: number, spec: number, damage: number, traits?: number): RaidMemberEntry {
  return traits === undefined
    ? [player, spec, 870, damage, 0, 0, 0, 0, 0, 0]
    : [player, spec, 870, damage, 0, 0, 0, 0, 0, 0, '', [], traits];
}

const nythendraFile: RaidBossFile = {
  version: 1,
  boss: 'nythendra',
  difficulty: 'mythic',
  guilds: [['Miracle', 'Evermoon', 1, 3676]],
  players: [
    ['Alpha', 'Evermoon', 8, 10, 0, 'Miracle'],
    ['Beta', 'Evermoon', 8, 10, 0, 'Miracle'],
    ['Gamma', 'Evermoon', 8, 10, 0, 'Pickup Heroes']
  ],
  logs: [
    ['Tauri', 10, 1_000, 100_000, 0, 1, 0, 0, 0, [member(0, 64, 100_000_000), member(1, 63, 200_000_000)], []],
    ['Tauri', 11, 2_000, 100_000, 0, 1, 0, 0, 0, [member(0, 64, 300_000_000), member(2, 64, 150_000_000)], []]
  ]
};

const ilgynothFile: RaidBossFile = { version: 1, boss: 'ilgynoth', difficulty: 'mythic', guilds: [], players: [], logs: [] };

class FakeDataFiles {
  constructor(private readonly files: Readonly<Record<string, unknown>>) {}

  fetchJson<T>(path: string): Observable<T> {
    return of(this.files[path] as T);
  }

  refresh(): void {}
}

async function openPage(index: RaidLogsIndexFile, bossFiles: Readonly<Record<string, RaidBossFile>> = {}, query = '') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'raid-logs/leaderboard', component: RaidLogsLeaderboardPageComponent }]),
      provideLocationMocks(),
      {
        provide: DataFileService,
        useValue: new FakeDataFiles({
          'raid-log-data/index.json': index,
          'raid-log-data/nythendra-mythic.json': nythendraFile,
          'raid-log-data/ilgynoth-mythic.json': ilgynothFile,
          'assets/data/raid-genders.json': { v: 1, female: {} },
          ...bossFiles
        })
      }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(`/raid-logs/leaderboard?difficulty=mythic${query}`, RaidLogsLeaderboardPageComponent);
  harness.detectChanges();
  return { harness, element: harness.routeNativeElement as HTMLElement };
}

async function open(index: RaidLogsIndexFile) {
  return (await openPage(index)).element;
}

function guildCells(element: HTMLElement) {
  return [...element.querySelectorAll('tbody td.guild')].map(cell =>
    [cell.textContent?.trim(), cell.querySelector('a')?.getAttribute('href') ?? null]);
}

function rows(element: HTMLElement) {
  return [...element.querySelectorAll('tbody tr')].map(row => {
    const rankMove = row.querySelector('td.rank .rank-move');
    const scoreChange = row.querySelector('td.score .value-change');
    return [
      row.querySelector('.character-name')?.textContent,
      rankMove?.querySelector('[aria-hidden="true"]')?.textContent ?? '',
      rankMove?.classList.contains('up') ?? false,
      row.querySelector('td.rank .rank-new')?.textContent ?? '',
      (row.querySelector('.score-value') ?? row.querySelector('td.score'))?.textContent?.trim(),
      scoreChange?.querySelector('[aria-hidden="true"]')?.textContent ?? '',
      scoreChange?.classList.contains('up') ?? false
    ];
  });
}

describe('RaidLogsLeaderboardPageComponent changes since the last scan', () => {
  it('puts the rank change beside the rank and the score change beside the score, green only for gains', async () => {
    const element = await open(indexFile);

    expect(element.querySelector('table')?.classList.contains('with-changes')).toBe(true);
    expect(rows(element)).toEqual([
      ['Alpha', '▲1', true, '', '6,969', '+3,485', true],
      ['Beta', '▼1', false, '', '4,646', '−2,323', false],
      ['Gamma', '', false, 'New', '3,484', '', false]
    ]);
    expect(element.querySelector('.rank-move')?.getAttribute('title')).toBe('Climbed 1 rank since the last scan');
    expect(element.querySelector('.rank-move .visually-hidden')?.textContent).toBe(', Climbed 1 rank since the last scan');
    expect(element.querySelector('.value-change .visually-hidden')?.textContent).toBe(', +3,485 score since the last scan');
  });

  it('shows plain ranks and scores when there is no earlier scan to compare with', async () => {
    const element = await open({ ...indexFile, newLogs: undefined });

    expect(element.querySelector('table')?.classList.contains('with-changes')).toBe(false);
    expect(rows(element)).toEqual([
      ['Alpha', '', false, '', '6,969', '', false],
      ['Beta', '', false, '', '4,646', '', false],
      ['Gamma', '', false, '', '3,484', '', false]
    ]);
  });
});

describe('RaidLogsLeaderboardPageComponent role tabs', () => {
  const [ALPHA, SHIELD, WALL, MENDER] = [0, 1, 2, 3];
  const [FIRE, HOLY, PROTECTION] = [63, 65, 66];

  const roleIndex: RaidLogsIndexFile = {
    ...indexFile,
    difficulties: [{ ...indexFile.difficulties[0], kills: 1 }],
    specs: [...indexFile.specs, { id: HOLY, class: 2, name: 'Holy', role: 'healer' }, { id: PROTECTION, class: 2, name: 'Protection', role: 'tank' }],
    logs: [indexFile.logs[0]],
    newLogs: undefined
  };

  const healing = (player: number, spec: number, damage: number, healed: number): RaidMemberEntry =>
    [player, spec, 870, damage, healed, 0, 0, 0, 0, 0];

  const roleFile: RaidBossFile = {
    ...nythendraFile,
    players: [
      ['Alpha', 'Evermoon', 8, 10, 0, 'Miracle'],
      ['Shield', 'Evermoon', 2, 1, 0, 'Miracle'],
      ['Wall', 'Evermoon', 2, 1, 0, 'Miracle'],
      ['Mender', 'Evermoon', 2, 10, 0, 'Miracle']
    ],
    logs: [['Tauri', 10, 1_000, 100_000, 0, 1, 0, 0, 0, [
      member(ALPHA, FIRE, 200_000_000),
      healing(SHIELD, PROTECTION, 300_000_000, 90_000_000),
      healing(WALL, PROTECTION, 150_000_000, 0),
      healing(MENDER, HOLY, 0, 50_000_000)
    ], []]]
  };

  const openRoles = (query = '') => openPage(roleIndex, { 'raid-log-data/nythendra-mythic.json': roleFile }, query);

  function tabs(element: HTMLElement) {
    return [...element.querySelectorAll<HTMLButtonElement>('[role="tablist"][aria-label="Rank by"] [role="tab"]')];
  }

  function activeTab(element: HTMLElement) {
    return tabs(element).find(tab => tab.getAttribute('aria-selected') === 'true')?.textContent?.trim();
  }

  function listed(element: HTMLElement) {
    return [...element.querySelectorAll('tbody tr')].map(row => [
      row.querySelector('.character-name')?.textContent,
      row.querySelector('.score-value')?.textContent?.trim(),
      row.querySelector('.character-name')?.getAttribute('href')
    ]);
  }

  it('offers DPS, Tank and Healer, in that order, and opens on DPS without the tanks', async () => {
    const { element } = await openRoles();

    expect(tabs(element).map(tab => tab.textContent?.trim())).toEqual(['DPS', 'Tank', 'Healer']);
    expect(activeTab(element)).toBe('DPS');
    expect(listed(element)).toEqual([['Alpha', '6,969', '/alpha-evermoon/raids?difficulty=mythic&metric=dps']]);
  });

  it('ranks the tanks on DPS against the best tank, and the healers on HPS against the best healer', async () => {
    const { harness, element } = await openRoles();
    const location = TestBed.inject(Location);

    tabs(element)[1].click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/leaderboard?difficulty=mythic&role=tank');
    expect(activeTab(element)).toBe('Tank');
    expect(listed(element)).toEqual([
      ['Shield', '6,969', '/shield-evermoon/raids?difficulty=mythic&metric=dps'],
      ['Wall', '3,484', '/wall-evermoon/raids?difficulty=mythic&metric=dps']
    ]);

    tabs(element)[2].click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/leaderboard?difficulty=mythic&role=healer');
    expect(listed(element)).toEqual([['Mender', '6,969', '/mender-evermoon/raids?difficulty=mythic&metric=hps']]);

    tabs(element)[0].click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/leaderboard?difficulty=mythic');
  });

  it.each([
    ['&role=tank', 'Tank'],
    ['&role=healer', 'Healer'],
    ['&metric=hps', 'Healer'],
    ['&role=melee', 'DPS']
  ])('opens %s on %s', async (query, tab) => {
    expect(activeTab((await openRoles(query)).element)).toBe(tab);
  });

  it("lists only the classes with a spec on the tab, and picks a class's only spec there", async () => {
    const { harness } = await openRoles('&role=tank&class=2');
    const page = harness.routeDebugElement?.componentInstance as RaidLogsLeaderboardPageComponent;

    expect(page.classOptions().map(option => option.label)).toEqual(['All classes', 'Paladin']);
    expect(page.specFilter()).toBe(PROTECTION);
  });
});

describe('RaidLogsLeaderboardPageComponent colours', () => {
  const gold = 'rgb(255, 209, 0)';
  const purple = 'rgb(163, 54, 237)';
  const blue = 'rgb(0, 112, 222)';
  const green = 'rgb(31, 255, 0)';
  const white = 'rgb(255, 255, 255)';
  const fireMage = 18;

  const twentyMages: RaidBossFile = {
    ...nythendraFile,
    players: Array.from({ length: 20 }, (_, player) => [`Mage${String.fromCharCode(65 + player)}`, 'Evermoon', 8, 10, 0, 'Miracle']),
    logs: [[
      'Tauri', 10, 1_000, 100_000, 0, 1, 0, 0, 0,
      Array.from({ length: 20 }, (_, player) => member(player, player === fireMage ? 63 : 64, (player + 1) * 10_000_000)),
      []
    ]]
  };

  const oneKill: RaidLogsIndexFile = {
    ...indexFile,
    difficulties: [{ ...indexFile.difficulties[0], kills: 1 }],
    logs: [indexFile.logs[0]],
    newLogs: undefined
  };

  function colours(element: HTMLElement) {
    return [...element.querySelectorAll<HTMLTableRowElement>('tbody tr')].map(row => [
      row.querySelector('.character-name')?.textContent,
      row.querySelector<HTMLElement>('td.rank')?.style.color,
      row.querySelector<HTMLElement>('td.score')?.style.color
    ]);
  }

  it('colours the rank and the score by where the score stands among every character on the tab, like Mythic+', async () => {
    const { element } = await openPage(oneKill, { 'raid-log-data/nythendra-mythic.json': twentyMages });
    const shown = colours(element);

    expect(shown.length).toBe(20);
    expect([shown[0], shown[1], shown[4], shown[11], shown[19]]).toEqual([
      ['MageT', gold, gold],
      ['MageS', purple, purple],
      ['MageP', blue, blue],
      ['MageI', green, green],
      ['MageA', white, white]
    ]);
  });

  it('keeps the colours of the whole tab when a spec filter leaves one character', async () => {
    const { element } = await openPage(oneKill, { 'raid-log-data/nythendra-mythic.json': twentyMages }, '&class=8&spec=63');

    expect(colours(element)).toEqual([['MageS', purple, purple]]);
  });
});

describe('RaidLogsLeaderboardPageComponent guild links', () => {
  const withHeroic: RaidLogsIndexFile = {
    ...indexFile,
    difficulties: [{ id: 15, slug: 'heroic', name: 'Heroic', shortName: 'H', kills: 1 }, ...indexFile.difficulties],
    logs: [...indexFile.logs, ['Tauri', 12, 0, 15, 3_000, 100_000, 0, 1, 0, 0, 20]]
  };

  const nythendraHeroic: RaidBossFile = {
    ...nythendraFile,
    difficulty: 'heroic',
    logs: [['Tauri', 12, 3_000, 100_000, 0, 1, 0, 0, 0, [member(0, 64, 100_000_000), member(2, 64, 50_000_000)], []]]
  };

  function difficultyButton(element: HTMLElement, name: string) {
    return [...element.querySelectorAll<HTMLButtonElement>('.difficulty-switch button')].find(button => button.textContent?.trim() === name);
  }

  it('opens the guild page on the difficulty picked, and leaves a guild without a guild kill as plain text', async () => {
    const { harness, element } = await openPage(withHeroic, { 'raid-log-data/nythendra-heroic.json': nythendraHeroic });

    expect(guildCells(element)).toEqual([
      ['Miracle', '/raid-logs/guild/evermoon/Miracle?difficulty=mythic'],
      ['Miracle', '/raid-logs/guild/evermoon/Miracle?difficulty=mythic'],
      ['Pickup Heroes', null]
    ]);

    difficultyButton(element, 'Heroic')?.click();
    harness.detectChanges();

    expect(guildCells(element)).toEqual([
      ['Miracle', '/raid-logs/guild/evermoon/Miracle?difficulty=heroic'],
      ['Pickup Heroes', null]
    ]);
  });

  it('ends with Traits from the latest kill whose traits are known, and a dash for a character with none', async () => {
    const withTraits: RaidBossFile = {
      ...nythendraFile,
      logs: [
        ['Tauri', 10, 1_000, 100_000, 0, 1, 0, 0, 0, [member(0, 64, 100_000_000, 45), member(1, 63, 200_000_000, 50)], []],
        ['Tauri', 11, 2_000, 100_000, 0, 1, 0, 0, 0, [member(0, 64, 300_000_000), member(2, 64, 150_000_000)], []]
      ]
    };
    const { element } = await openPage(indexFile, { 'raid-log-data/nythendra-mythic.json': withTraits });

    expect([...element.querySelectorAll('thead th')].at(-1)?.textContent?.trim()).toBe('Traits');
    expect([...element.querySelectorAll('tbody tr')].map(row => [
      row.querySelector('.character-name')?.textContent,
      row.querySelector('td:last-child')?.textContent?.trim()
    ])).toEqual([
      ['Alpha', '45'],
      ['Beta', '50'],
      ['Gamma', '–']
    ]);
  });

  it('shows no tooltip on a guild name', async () => {
    const { element } = await openPage(indexFile);
    const cells = [...element.querySelectorAll('tbody td.guild')];

    expect(cells.length).toBe(3);
    expect(cells.filter(cell => cell.hasAttribute('title') || cell.querySelector('[title]'))).toEqual([]);
  });

  it('hangs the nuts beside the guild of a player from deeznuts and of no one else', async () => {
    const withDeeznuts: RaidBossFile = {
      ...nythendraFile,
      players: [
        ['Alpha', 'Evermoon', 8, 10, 0, 'Newcomers'],
        ['Beta', 'Evermoon', 8, 10, 0, 'Newcomers'],
        ['Gamma', 'Evermoon', 8, 10, 0, 'deeznuts']
      ]
    };
    const { element } = await openPage(indexFile, { 'raid-log-data/nythendra-mythic.json': withDeeznuts });

    expect([...element.querySelectorAll('tbody tr')].map(row => [
      row.querySelector('.character-name')?.textContent,
      [...row.querySelector('td.guild > .guild-label')?.childNodes ?? []]
        .filter(node => node.nodeType !== Node.COMMENT_NODE)
        .map(node => node instanceof Element && node.localName.startsWith('app-') ? node.localName : node.textContent?.trim())
        .filter(Boolean)
    ])).toEqual([
      ['Alpha', ['Newcomers']],
      ['Beta', ['Newcomers']],
      ['Gamma', ['deeznuts', 'app-guild-badge']]
    ]);
  });

  it('shows a cross-faction guild in one colour, not in its players\' faction colours', async () => {
    const crossFaction: RaidBossFile = {
      ...nythendraFile,
      players: [
        ['Alpha', 'Evermoon', 8, 10, 0, 'Newcomers'],
        ['Beta', 'Evermoon', 8, 10, 0, 'Newcomers'],
        ['Gamma', 'Evermoon', 8, 1, 0, 'Newcomers']
      ]
    };
    const { element } = await openPage(indexFile, { 'raid-log-data/nythendra-mythic.json': crossFaction });

    expect([...element.querySelectorAll('tbody tr')].map(row => [
      row.querySelector('.character-name')?.textContent,
      row.querySelector('td.guild')?.textContent?.trim(),
      [...row.querySelector('td.guild')?.classList ?? []].filter(name => name.startsWith('faction'))
    ])).toEqual([
      ['Alpha', 'Newcomers', []],
      ['Beta', 'Newcomers', []],
      ['Gamma', 'Newcomers', []]
    ]);
  });
});

describe('RaidLogsLeaderboardPageComponent score explanation', () => {
  it('lists Elerethe Renferal as a boss that does not count for the score', async () => {
    const elerethe = { id: 1876, slug: 'elerethe-renferal', name: 'Elerethe Renferal' };
    const eleretheFile: RaidBossFile = { ...nythendraFile, boss: 'elerethe-renferal' };
    const { harness, element } = await openPage(
      { ...indexFile, bosses: [...indexFile.bosses, elerethe] },
      { 'raid-log-data/elerethe-renferal-mythic.json': eleretheFile });

    element.querySelector<HTMLButtonElement>('.info-button')!.click();
    harness.detectChanges();

    const tops = [...element.querySelectorAll('.top-list li')].map(item =>
      [item.querySelector('.top-boss')?.textContent, item.querySelector('.top-value, .muted')?.textContent?.trim()]);
    expect(tops.find(([boss]) => boss === 'Elerethe')).toEqual(['Elerethe', 'Little spiders hehe']);
    expect(tops.find(([boss]) => boss === 'Nythendra')?.[1]).toContain('Alpha');
  });
});
