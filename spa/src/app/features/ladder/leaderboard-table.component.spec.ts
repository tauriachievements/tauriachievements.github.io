import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LeaderboardTableComponent } from './leaderboard-table.component';
import { LadderPlayerView } from './ladder.types';

function createPlayer(overrides: Partial<LadderPlayerView> = {}): LadderPlayerView {
  return {
    name: 'Larahh',
    race: 4,
    gender: 1,
    class: 11,
    realm: 'Tauri',
    guild: 'Outlaws',
    faction: 'Alliance',
    achievementPoints: 20905,
    honorableKills: 230025,
    appearanceCount: 4468,
    achievementsTotal: 25060,
    playedTime: 814779,
    ilvl: 873.5,
    level10Day: 0,
    isNewCharacter: false,
    achievementPointsDelta: 20,
    achievementRankDelta: 1,
    honorableKillsDelta: 0,
    honorableKillsRankDelta: 0,
    appearanceCountDelta: -3,
    appearanceRankDelta: 0,
    achievementsTotalDelta: 70,
    achievementsTotalRankDelta: 0,
    playedTimeDelta: 110,
    playedTimeRankDelta: 0,
    mountCount: 281,
    mountCountDelta: 2,
    mountRankDelta: 0,
    rank: 1,
    raceIcon: '',
    classIcon: '11',
    nameParts: [{ text: 'Larahh', isMatch: false }],
    guildParts: [{ text: 'Outlaws', isMatch: false }],
    gladiatorTitleCount: 0,
    gladiatorMountCount: 0,
    ratedBattlegroundHeroCount: 0,
    realmFirstCount: 0,
    isNewRareAchievementCharacter: false,
    ...overrides
  };
}

function setCompactScreen(matches: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches, media: query }));
}

async function render(players: LadderPlayerView[]) {
  await TestBed.configureTestingModule({ imports: [LeaderboardTableComponent] }).compileComponents();
  const fixture = TestBed.createComponent(LeaderboardTableComponent);
  fixture.componentRef.setInput('players', players);
  fixture.detectChanges();
  return fixture;
}

describe('LeaderboardTableComponent names', () => {
  it('draws a plain name in its class colour and leaves a glowing one to its tone', async () => {
    const fixture = await render([
      createPlayer({ level10Day: 15000 }),
      createPlayer({ name: 'Spuky', rank: 2, level10Day: 15000, gladiatorTitleCount: 1 })
    ]);
    const [plain, glowing] = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.player-name');

    expect(plain.style.color).toBe('rgb(255, 125, 10)');
    expect(glowing.style.color).toBe('');
    expect(glowing.classList).toContain('name-text--title');
  });
});

describe('LeaderboardTableComponent row details', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens one row at a time and closes it again from its toggle', async () => {
    const fixture = await render([createPlayer(), createPlayer({ name: 'Spuky', rank: 2 })]);
    const element: HTMLElement = fixture.nativeElement;
    const toggles = () => element.querySelectorAll<HTMLButtonElement>('.row-toggle');

    toggles()[0].click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.player-details-row').length).toBe(1);
    expect(toggles()[0].getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector(`#${toggles()[0].getAttribute('aria-controls')}`)).not.toBeNull();

    toggles()[1].click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.player-details-row').length).toBe(1);
    expect(toggles()[0].getAttribute('aria-expanded')).toBe('false');
    expect(toggles()[1].getAttribute('aria-expanded')).toBe('true');

    toggles()[1].click();
    fixture.detectChanges();
    expect(element.querySelector('.player-details-row')).toBeNull();
  });

  it('lists the realm, guild and every metric in the details panel', async () => {
    const fixture = await render([createPlayer()]);
    fixture.nativeElement.querySelector('.row-toggle').click();
    fixture.detectChanges();

    const labels = [...fixture.nativeElement.querySelectorAll('.player-details dt')].map((dt: Element) => dt.textContent?.trim());
    expect(labels).toEqual([
      'Realm',
      'Guild',
      'Character achievements',
      'Account-wide achievements',
      'Honorable kills',
      'Time played',
      'Item level',
      'Appearances',
      'Mounts'
    ]);
    expect(fixture.nativeElement.querySelector('.player-details a.guild-name')?.textContent?.trim()).toBe('Outlaws');
  });

  it('shows a change only for metrics that moved', () => {
    const component = TestBed.createComponent(LeaderboardTableComponent).componentInstance;
    const metrics = component.getDetailMetrics(createPlayer());
    const byLabel = new Map(metrics.map((metric) => [metric.label, metric]));

    expect(byLabel.get('Character achievements')).toMatchObject({ delta: '+20', deltaClass: 'positive' });
    expect(byLabel.get('Appearances')).toMatchObject({ delta: '-3', deltaClass: 'negative' });
    expect(byLabel.get('Mounts')).toEqual({ label: 'Mounts', value: '281', delta: '+2', deltaClass: 'positive' });
    expect(byLabel.get('Honorable kills')?.delta).toBeUndefined();
    expect(byLabel.get('Item level')).toEqual({ label: 'Item level', value: (873.5).toLocaleString('en-US') });
  });

  it('lists the name tooltip\'s rare achievements in the details panel', async () => {
    const fixture = await render([createPlayer({
      isNewRareAchievementCharacter: true,
      rareAchievementSummaryLabel: 'Hero of the Alliance: Prideful\n1 Gladiator mount'
    })]);
    fixture.nativeElement.querySelector('.row-toggle').click();
    fixture.detectChanges();

    const rareItem = fixture.nativeElement.querySelector('.player-details-wide');
    expect(rareItem.querySelector('dt').textContent.trim()).toBe('Rare achievements');
    expect([...rareItem.querySelectorAll('dd')].map((dd: Element) => dd.textContent?.trim())).toEqual([
      'New rare character found',
      'Hero of the Alliance: Prideful',
      '1 Gladiator mount'
    ]);
  });

  it('leaves out the rare achievements item for a player without any', async () => {
    const fixture = await render([createPlayer()]);
    fixture.nativeElement.querySelector('.row-toggle').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.player-details-wide')).toBeNull();
  });

  it('shows no account-wide value or change for a player without that data', () => {
    const component = TestBed.createComponent(LeaderboardTableComponent).componentInstance;
    const metric = component
      .getDetailMetrics(createPlayer({ achievementsTotal: -1, achievementsTotalDelta: 5 }))
      .find((item) => item.label === 'Account-wide achievements');

    expect(metric).toEqual({ label: 'Account-wide achievements', value: '–' });
  });

  it('shows no mount count or change before a scan has counted mounts', () => {
    const component = TestBed.createComponent(LeaderboardTableComponent).componentInstance;
    const metric = component
      .getDetailMetrics(createPlayer({ mountCount: -1, mountCountDelta: 5 }))
      .find((item) => item.label === 'Mounts');

    expect(metric).toEqual({ label: 'Mounts', value: '–' });
  });

  it('shows the mount count in its own column after Appearances, with a dash when it is unknown', async () => {
    const fixture = await render([createPlayer(), createPlayer({ name: 'Walker', rank: 2, mountCount: -1, mountCountDelta: 0 })]);
    const element: HTMLElement = fixture.nativeElement;
    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    const mountColumn = headers.indexOf('Mounts');
    const mountCell = (row: number) => element.querySelectorAll('tbody tr')[row].querySelectorAll('td')[mountColumn];

    expect(headers.at(-1)).toBe('Mounts');
    expect(mountCell(0).querySelector('.metric-value')?.textContent?.trim()).toBe('281');
    expect(mountCell(0).querySelector('.metric-delta')?.textContent?.trim()).toBe('+2');
    expect(mountCell(1).querySelector('.metric-value')?.textContent?.trim()).toBe('–');
  });

  it('shows the mount rank change only while sorted by mounts', async () => {
    const fixture = await render([createPlayer({ mountRankDelta: 4 })]);
    const element: HTMLElement = fixture.nativeElement;
    const pills = () => [...element.querySelectorAll('.metric-rank-pill')].map((pill) => pill.textContent?.trim());

    expect(pills()).toEqual(['+1']);
    fixture.componentRef.setInput('currentSort', 'mountCount');
    fixture.detectChanges();
    expect(pills()).toEqual(['+4']);
  });

  it('puts every total before its change, so the totals line up', async () => {
    const fixture = await render([createPlayer({ honorableKillsDelta: 28 })]);
    const metrics = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.metric-inline')];

    expect(metrics.length).toBe(6);
    for (const metric of metrics) {
      expect([...metric.children].map((part) => part.classList[0])).toEqual(['metric-value', 'metric-gain', 'metric-rank']);
    }
  });

  it('marks only the column the table is sorted by', async () => {
    const fixture = await render([createPlayer()]);
    const element: HTMLElement = fixture.nativeElement;
    const sorted = (cells: string) =>
      [...element.querySelectorAll(cells)].flatMap((cell, index) => (cell.classList.contains('is-sorted') ? [index] : []));

    expect([sorted('thead th'), sorted('tbody td')]).toEqual([[5], [5]]);
    fixture.componentRef.setInput('currentSort', 'ilvl');
    fixture.detectChanges();
    expect([sorted('thead th'), sorted('tbody td')]).toEqual([[9], [9]]);
  });

  it('toggles from a row tap on phones, but not from links or on wider screens', () => {
    const component = TestBed.createComponent(LeaderboardTableComponent).componentInstance;
    const player = createPlayer();
    const cell = document.createElement('td');
    const link = document.createElement('a');
    cell.appendChild(link);
    const clickOn = (target: Element) => ({ target }) as unknown as MouseEvent;

    setCompactScreen(true);
    component.onRowClick(clickOn(link), player);
    expect(component.isExpanded(player)).toBe(false);
    component.onRowClick(clickOn(cell), player);
    expect(component.isExpanded(player)).toBe(true);

    component.togglePlayerDetails(player);
    setCompactScreen(false);
    component.onRowClick(clickOn(cell), player);
    expect(component.isExpanded(player)).toBe(false);
  });
});
