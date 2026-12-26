import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MythicPlusAffix, MythicPlusDungeon, MythicPlusMember, MythicPlusRun } from './mythic-plus';
import { MythicPlusGuildsListComponent } from './mythic-plus-guilds-list.component';
import { MythicPlusPlayersListComponent } from './mythic-plus-players-list.component';
import { MythicPlusRunsListComponent } from './mythic-plus-runs-list.component';
import { MythicPlusWeekAffixesComponent } from './mythic-plus-week-affixes.component';
import { GuildRow, PlayerRow, RunRow, toMemberView, toRunView } from './mythic-plus-views';

const dungeon: MythicPlusDungeon = {
  id: 'brh', challengeId: 199, shortName: 'BRH', name: 'Black Rook Hold',
  timerSeconds: 2340, icon: 'brh.png', runCount: 1, bestScore: 200
};
const otherDungeon: MythicPlusDungeon = { ...dungeon, id: 'cos', shortName: 'COS', name: 'Court of Stars' };

const affixes: MythicPlusAffix[] = [
  { id: 6, name: 'Raging', level: 4, icon: 'raging.png', description: 'Enemies enrage.' },
  { id: 3, name: 'Volcanic', level: 7, icon: 'volcanic.png', description: 'Flames erupt.' }
];

function member(name: string, role: MythicPlusMember['role'], guild?: string): MythicPlusMember {
  return { name, realm: 'Evermoon', guild, class: 1, race: 1, gender: 0, spec: 'Arms', role };
}

function runRow(
  id: string,
  rank: number,
  roster = [member('Dps', 'dps'), member('Tank', 'tank'), member('Healer', 'healer')]
): RunRow {
  const run: MythicPlusRun = {
    id,
    dungeon: 'brh',
    keyLevel: 15,
    clearTimeSeconds: 1800,
    score: 150,
    completedAt: '2026-10-01T20:00:00Z',
    affixes: [6, 3], week: 'fortified',
    roster
  };
  return { ...toRunView(run, dungeon, new Map(affixes.map(affix => [affix.id, affix])), { tiers: undefined, dungeons: 9 }), rank };
}

function playerRow(name: string, guild?: string): PlayerRow {
  return {
    key: `${name}-Evermoon`,
    rank: 1,
    member: toMemberView(member(name, 'dps', guild)),
    score: 300,
    color: 'rgb(163, 54, 237)',
    bests: [
      {
        dungeon, week: 'fortified', keyLevel: 15, timed: true, upgrades: 2, clearTime: '00:30:00', score: 150, raisedScore: false,
        weeks: [{ week: 'fortified', keyLevel: 15, timed: true, points: 75, raisedScore: false }]
      },
      undefined
    ]
  };
}

beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

describe('MythicPlusRunsListComponent', () => {
  function render(cards: boolean) {
    const fixture = TestBed.createComponent(MythicPlusRunsListComponent);
    fixture.componentRef.setInput('rows', [runRow('a', 1), runRow('b', 2)]);
    fixture.componentRef.setInput('cards', cards);
    fixture.detectChanges();
    return fixture;
  }

  it('renders a card per run on narrow screens, with the group tank first', () => {
    const element: HTMLElement = render(true).nativeElement;

    expect(element.querySelector('table')).toBeNull();
    expect(element.querySelectorAll('.run-card').length).toBe(2);
    const names = [...element.querySelectorAll('.run-card')[0].querySelectorAll('.card-member')].map(node => node.textContent);
    expect(names).toEqual(['Tank', 'Healer', 'Dps']);
  });

  it('sizes the cards rank column for the widest rank on the page', () => {
    const fixture = TestBed.createComponent(MythicPlusRunsListComponent);
    fixture.componentRef.setInput('rows', [runRow('a', 38038), runRow('b', 7975)]);
    fixture.componentRef.setInput('cards', true);
    fixture.detectChanges();

    const list: HTMLElement = fixture.nativeElement.querySelector('.run-cards');
    expect(list.style.getPropertyValue('--rank-width')).toBe('5.5');
  });

  it('shows the points each run adds instead of its run score, with the run score on hover', () => {
    for (const cards of [true, false]) {
      const fixture = render(cards);
      const score: HTMLElement = fixture.nativeElement.querySelector(cards ? '.card-score' : 'td.col-score');
      expect([score.textContent?.trim(), score.getAttribute('title')]).toEqual([cards ? 'Score 75' : '75', 'Run score 150']);
    }
  });

  it('renders the table on wide screens', () => {
    const element: HTMLElement = render(false).nativeElement;

    expect(element.querySelector('.run-card')).toBeNull();
    expect(element.querySelectorAll('tbody .run-row').length).toBe(2);
  });

  it('lists every tank and healer of an unusual group in the table, one under the other', () => {
    const fixture = TestBed.createComponent(MythicPlusRunsListComponent);
    fixture.componentRef.setInput('rows', [runRow('a', 1, [
      member('Hanate', 'tank'), member('Glunky', 'healer'), member('Alonya', 'dps'),
      member('Lastguard', 'tank'), member('Mender', 'healer')
    ])]);
    fixture.detectChanges();

    const cells = [...fixture.nativeElement.querySelectorAll('.run-row td.col-member, .run-row td.col-dps')]
      .map((cell: Element) => [...cell.querySelectorAll('a.member-link')].map(link => link.firstChild?.textContent));
    expect(cells).toEqual([['Hanate', 'Lastguard'], ['Glunky', 'Mender'], ['Alonya']]);
  });

  it('links names in the table and in the run details to their profiles, not the armory', () => {
    const fixture = render(false);
    fixture.componentRef.setInput('expandedRunId', 'a');
    fixture.detectChanges();

    const tableLink: HTMLAnchorElement = fixture.nativeElement.querySelector('.run-row a.member-link');
    const rosterLink: HTMLAnchorElement = fixture.nativeElement.querySelector('.roster-card a');
    expect(tableLink.getAttribute('href')).toBe('/tank-evermoon/mythic-plus');
    expect(tableLink.getAttribute('target')).toBeNull();
    expect(rosterLink.getAttribute('href')).toBe('/tank-evermoon/mythic-plus');
  });

  it('asks to toggle a run when its card is tapped, and shows the details it is given', () => {
    const fixture = render(true);
    const toggled: string[] = [];
    fixture.componentInstance.toggleRun.subscribe(id => toggled.push(id));

    (fixture.nativeElement.querySelectorAll('.run-card-summary')[1] as HTMLButtonElement).click();
    expect(toggled).toEqual(['b']);

    fixture.componentRef.setInput('expandedRunId', 'b');
    fixture.detectChanges();
    const cards = fixture.nativeElement.querySelectorAll('.run-card');
    expect(cards[1].querySelector('app-mythic-plus-run-details')).not.toBeNull();
    expect(cards[1].querySelector('.run-card-summary').getAttribute('aria-expanded')).toBe('true');
    expect(cards[0].querySelector('app-mythic-plus-run-details')).toBeNull();
  });

  const videoUrl = 'https://www.youtube.com/watch?v=b5DZMFugfXY';

  it('links a run\'s video from a nameless column right of Completed, without toggling the run', () => {
    const fixture = TestBed.createComponent(MythicPlusRunsListComponent);
    fixture.componentRef.setInput('rows', [{ ...runRow('a', 1), video: videoUrl }, runRow('b', 2)]);
    fixture.componentRef.setInput('completed', true);
    fixture.detectChanges();
    const toggled: string[] = [];
    fixture.componentInstance.toggleRun.subscribe(id => toggled.push(id));

    const headers: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('thead th')];
    expect(headers.at(-2)?.classList).toContain('col-completed');
    expect(headers.at(-1)?.querySelector('.visually-hidden')?.textContent).toBe('Video');
    expect(headers.at(-1)?.textContent?.trim()).toBe('Video');

    const rows: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('tbody .run-row')];
    const link = rows[0].querySelector<HTMLAnchorElement>('td.col-video:last-child a.video-link');
    expect(link?.getAttribute('href')).toBe(videoUrl);
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('aria-label')).toBe('Watch the video of this run');
    expect(rows[1].querySelector('a.video-link')).toBeNull();
    expect(rows[1].querySelectorAll('td').length).toBe(rows[0].querySelectorAll('td').length);

    link?.addEventListener('click', event => event.preventDefault());
    link?.click();
    expect(toggled).toEqual([]);
  });

  it('spans the details row across the video column', () => {
    const fixture = TestBed.createComponent(MythicPlusRunsListComponent);
    fixture.componentRef.setInput('rows', [runRow('a', 1)]);
    fixture.componentRef.setInput('completed', true);
    fixture.componentRef.setInput('expandedRunId', 'a');
    fixture.detectChanges();

    const columns = fixture.nativeElement.querySelectorAll('thead th').length;
    expect(fixture.nativeElement.querySelector('.details-row td').getAttribute('colspan')).toBe(String(columns));
  });

  it('marks a card whose run has a video, and links the video from the run details', () => {
    const fixture = TestBed.createComponent(MythicPlusRunsListComponent);
    fixture.componentRef.setInput('rows', [{ ...runRow('a', 1), video: videoUrl }, runRow('b', 2)]);
    fixture.componentRef.setInput('cards', true);
    fixture.componentRef.setInput('completed', true);
    fixture.componentRef.setInput('expandedRunId', 'a');
    fixture.detectChanges();

    const cards: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('.run-card')];
    expect(cards[0].querySelector('.run-card-summary .card-video')).not.toBeNull();
    expect(cards[1].querySelector('.card-video')).toBeNull();
    const watch = cards[0].querySelector<HTMLAnchorElement>('app-mythic-plus-run-details a.details-video');
    expect(watch?.getAttribute('href')).toBe(videoUrl);
    expect(watch?.getAttribute('target')).toBe('_blank');
    expect(watch?.textContent?.trim()).toBe('Watch the video');
  });

  it('shows the empty message instead of an empty list', () => {
    const fixture = TestBed.createComponent(MythicPlusRunsListComponent);
    fixture.componentRef.setInput('rows', []);
    fixture.componentRef.setInput('cards', true);
    fixture.componentRef.setInput('emptyMessage', 'No runs yet this week.');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('ol')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No runs yet this week.');
  });
});

describe('MythicPlusPlayersListComponent', () => {
  function render(cards: boolean, singleDungeon = false) {
    const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
    fixture.componentRef.setInput('rows', [playerRow('Alpha')]);
    fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
    fixture.componentRef.setInput('singleDungeon', singleDungeon);
    fixture.componentRef.setInput('cards', cards);
    fixture.detectChanges();
    return fixture;
  }

  it('lists only the dungeons a player has run as chips', () => {
    const chips = [...render(true).nativeElement.querySelectorAll('.best-chip')].map((chip: Element) => chip.textContent?.trim());
    expect(chips).toEqual(['BRH +15']);
  });

  it('shows best key and time on a card when one dungeon is picked', () => {
    const element: HTMLElement = render(true, true).nativeElement;
    expect(element.querySelector('.best-chip')).toBeNull();
    expect(element.querySelector('.card-time')?.textContent).toBe('00:30:00');
  });

  it('opens the profile from anywhere on a card, and links the name to it', () => {
    const fixture = render(true);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    (fixture.nativeElement.querySelector('.player-card .card-score') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(['/alpha-evermoon', 'mythic-plus']);
    expect(fixture.nativeElement.querySelector('.player-card a.card-name').getAttribute('href'))
      .toBe('/alpha-evermoon/mythic-plus');
  });

  it('links the guild to its ladder in table rows and cards', () => {
    for (const cards of [true, false]) {
      const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
      fixture.componentRef.setInput('rows', [playerRow('Alpha', 'Skill Issue'), playerRow('Solo')]);
      fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
      fixture.componentRef.setInput('cards', cards);
      fixture.detectChanges();
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const follow = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      const links = fixture.nativeElement.querySelectorAll(cards ? 'a.card-guild' : 'a.guild-link');
      expect(links).toHaveLength(1);
      expect(links[0].getAttribute('href')).toBe('/mythic-plus/guild/evermoon/Skill%20Issue');
      links[0].click();
      expect(follow).toHaveBeenCalledTimes(1);
      expect(navigate).not.toHaveBeenCalled();
      vi.restoreAllMocks();
    }
  });

  it('shows the overall rank instead of the guild on a guild ladder', () => {
    for (const cards of [true, false]) {
      const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
      fixture.componentRef.setInput('rows', [{
        ...playerRow('Alpha', 'Skill Issue'),
        overall: { rank: 1212, queryParams: { view: 'players', character: 'Alpha-Evermoon', page: 25 } }
      }]);
      fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
      fixture.componentRef.setInput('cards', cards);
      fixture.componentRef.setInput('ladder', 'guild');
      fixture.detectChanges();
      const element: HTMLElement = fixture.nativeElement;

      expect(element.querySelector('.col-guild, .card-guild')).toBeNull();
      if (cards) {
        expect(element.querySelector('.card-overall')?.textContent).toBe('#1,212 overall');
      } else {
        expect(element.querySelector('th.col-overall')?.textContent).toBe('Overall');
        expect(element.querySelector('a.overall-link')?.getAttribute('href'))
          .toBe('/mythic-plus?view=players&character=Alpha-Evermoon&page=25');
      }
    }
  });

  it('shows the primary spec icon after the class icon in cards and table rows', () => {
    for (const cards of [true, false]) {
      const icons = render(cards).nativeElement.querySelector('.player-icons');
      expect(icons.querySelector('.class-icon')).not.toBeNull();
      expect(icons.querySelector('.spec-icon img')).not.toBeNull();
      expect(icons.querySelector('.spec-icon')?.getAttribute('title')).toBeNull();
    }
  });

  it('shows the race icon last, after the class and spec icons, in cards and table rows', () => {
    for (const cards of [true, false]) {
      const icons: HTMLElement = render(cards).nativeElement.querySelector('.player-icons');
      expect([...icons.children].map(icon => icon.className)).toEqual(['class-icon', 'spec-icon', 'race-icon']);
      const race = icons.querySelector('.race-icon');
      expect(race?.getAttribute('src')).toBe('assets/race-icons/1-0.webp');
      expect(race?.getAttribute('alt')).toBe('Human');
    }
  });

  it('opens the profile from anywhere on a table row, and links the name to it', () => {
    const fixture = render(false);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    (fixture.nativeElement.querySelector('.player-row .col-rank') as HTMLElement).click();
    expect(navigate).toHaveBeenCalledWith(['/alpha-evermoon', 'mythic-plus']);
    expect(fixture.nativeElement.querySelector('.player-row a.member-link').getAttribute('href'))
      .toBe('/alpha-evermoon/mythic-plus');
  });

  it('shows only the immediate profile tooltip on a player row', () => {
    const element: HTMLElement = render(false).nativeElement;
    const row = element.querySelector('.player-row');

    expect(row?.getAttribute('title')).toBeNull();
    expect(row?.querySelector('.member-tooltip')).toBeNull();
    const tooltip = row?.querySelector('.profile-tooltip');
    expect(tooltip?.textContent?.trim()).toBe('Open the profile of Alpha');
    expect(tooltip?.parentElement?.classList).toContain('member-link');
  });

  it('picks out the highlighted player', () => {
    const fixture = render(false);
    fixture.componentRef.setInput('highlightKey', 'Alpha-Evermoon');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.player-row').classList).toContain('highlighted');
  });

  it('shows the Fortified and then the Tyrannical key of each dungeon in the wide table, a dash for a week without one', () => {
    const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
    const row = playerRow('Alpha');
    fixture.componentRef.setInput('rows', [{
      ...row,
      bests: [{
        ...row.bests[0]!,
        weeks: [
          { week: 'fortified', keyLevel: 15, timed: true, points: 75, raisedScore: false },
          { week: 'tyrannical', keyLevel: 14, timed: false, points: 62.5, raisedScore: false }
        ]
      }, undefined]
    }]);
    fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
    fixture.componentRef.setInput('cards', false);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;
    const cells = [...element.querySelectorAll('td.col-best')];
    const keys = cells.map(cell => [...cell.querySelectorAll('.week-key')]);

    expect(element.querySelector('.player-card')).toBeNull();
    expect([...element.querySelectorAll('th.col-best')].map(th => th.textContent?.trim())).toEqual(['BRH', 'COS']);
    expect(keys.map(week => week.map(key => ['fortified', 'tyrannical'].filter(name => key.classList.contains(name)))))
      .toEqual([[['fortified'], ['tyrannical']], [['fortified'], ['tyrannical']]]);
    expect(keys.map(week => week.map(key => key.textContent?.replace(/\s+/g, ' ').trim()))).toEqual([
      ['Fortified +15', 'Tyrannical +14 over time'],
      ['No Fortified key–', 'No Tyrannical key–']
    ]);
    expect(keys[0].map(key => key.classList.contains('over-time'))).toEqual([false, true]);
    expect(keys[1].map(key => key.classList.contains('missing'))).toEqual([true, true]);
  });

  it('shows the icons, the name and the guild on one line instead of a realm and a guild column', () => {
    const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
    fixture.componentRef.setInput('rows', [playerRow('Alpha', 'Skill Issue'), playerRow('Solo')]);
    fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
    fixture.componentRef.setInput('cards', false);
    fixture.detectChanges();
    const element: HTMLElement = fixture.nativeElement;

    expect([...element.querySelectorAll('thead th')].map(th => th.firstChild?.textContent?.trim()))
      .toEqual(['Rank', 'Player', 'BRH', 'COS', 'Score']);
    expect(element.querySelector('.col-guild')).toBeNull();
    const rows = [...element.querySelectorAll('.player-row')];
    expect(rows.map(row => [...(row.querySelector('.player-identity')?.children ?? [])].map(child => child.classList[0])))
      .toEqual([['player-icons', 'member-link', 'player-guild'], ['player-icons', 'member-link']]);
    expect(rows.map(row => row.querySelector('.player-guild')?.textContent?.trim())).toEqual(['Skill Issue', undefined]);
    expect(element.querySelector('.col-player .player-realm')).toBeNull();
  });

  it('shows score gained and upward rank movement in tables and cards', () => {
    for (const cards of [true, false]) {
      const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
      fixture.componentRef.setInput('rows', [{
        ...playerRow('Alpha'),
        change: { score: 12.3, rank: 4 }
      }]);
      fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
      fixture.componentRef.setInput('cards', cards);
      fixture.detectChanges();

      const rank: HTMLElement = fixture.nativeElement.querySelector('.rank-change');
      const score: HTMLElement = fixture.nativeElement.querySelector(cards ? '.card-score' : '.score-metric');
      expect(rank.textContent?.trim()).toBe('▲ 4');
      expect(rank.getAttribute('aria-label')).toBe('Climbed 4 ranks since the last scan');
      expect(score.classList).toContain('score-gained');
      expect(score.querySelector('.score-tooltip')?.textContent?.trim()).toBe('+12.3 score since the last scan');
      expect(score.querySelector('.score-change')).toBeNull();
      if (!cards) {
        expect(score.classList).toContain('score-metric');
      }
    }
  });

  it('marks the keys that raised the score in tables and cards, naming the best key each replaced', () => {
    const thirdDungeon: MythicPlusDungeon = { ...dungeon, id: 'nl', shortName: 'NL', name: "Neltharion's Lair" };
    const fourthDungeon: MythicPlusDungeon = { ...dungeon, id: 'dht', shortName: 'DHT', name: 'Darkheart Thicket' };
    for (const cards of [true, false]) {
      const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
      const row = playerRow('Alpha');
      const best = row.bests[0]!;
      fixture.componentRef.setInput('rows', [{
        ...row,
        change: { score: 12.3, rank: 4 },
        bests: [
          {
            ...best, keyLevel: 21, raisedScore: true, previousBest: { keyLevel: 20, timed: true, points: 70.1 },
            weeks: [
              {
                week: 'fortified', keyLevel: 21, timed: true, points: 75, raisedScore: true,
                previousBest: { keyLevel: 20, timed: true, points: 70.1 }
              },
              { week: 'tyrannical', keyLevel: 14, timed: false, points: 62.5, raisedScore: false }
            ]
          },
          {
            ...best, dungeon: otherDungeon, keyLevel: 18, raisedScore: true,
            weeks: [{ week: 'fortified', keyLevel: 18, timed: true, points: 75, raisedScore: true }]
          },
          {
            ...best, dungeon: thirdDungeon, week: 'tyrannical', keyLevel: 17, raisedScore: true,
            previousBest: { keyLevel: 17, timed: false, points: 47.5 },
            weeks: [{
              week: 'tyrannical', keyLevel: 17, timed: true, points: 75, raisedScore: true,
              previousBest: { keyLevel: 17, timed: false, points: 47.5 }
            }]
          },
          { ...best, dungeon: fourthDungeon, keyLevel: 16 }
        ]
      }]);
      fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon, thirdDungeon, fourthDungeon]);
      fixture.componentRef.setInput('cards', cards);
      fixture.detectChanges();

      const raised: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('.raised-score')];
      const labels = [
        'raised the score since the last scan, previous Fortified best +20 (70.1 points)',
        'raised the score since the last scan, first Fortified key in this dungeon',
        'raised the score since the last scan, previous Tyrannical best +17 over time (47.5 points)'
      ];
      if (cards) {
        expect(raised.map(node => node.getAttribute('title'))).toEqual(labels);
        expect(raised[0].querySelector('.visually-hidden')?.textContent).toBe(`, ${labels[0]}`);
      } else {
        expect(raised.map(node => node.closest('td')?.getAttribute('title'))).toEqual([
          `Black Rook Hold · Fortified +21 (75 points), ${labels[0]} · Tyrannical +14 over time (62.5 points)`,
          `Court of Stars · Fortified +18 (75 points), ${labels[1]}`,
          `Neltharion's Lair · Tyrannical +17 (75 points), ${labels[2]}`
        ]);
        expect(raised.map(node => node.classList.contains('week-key'))).toEqual([true, true, true]);
        expect(raised[0].querySelector('.visually-hidden:last-child')?.textContent).toBe(`, ${labels[0]}`);
      }
      expect(raised[0].textContent).toContain('+21');
    }
  });

  it('shows the score gained without a rank indicator on a filtered view', () => {
    const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
    fixture.componentRef.setInput('rows', [{ ...playerRow('Alpha'), change: { score: 8 } }]);
    fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
    fixture.componentRef.setInput('cards', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.rank-change')).toBeNull();
    expect(fixture.nativeElement.querySelector('.score-metric').classList).toContain('score-gained');
    expect(fixture.nativeElement.querySelector('.score-tooltip')?.textContent?.trim()).toBe('+8 score since the last scan');
  });

  it('does not show a rank indicator when the rank is unchanged', () => {
    const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
    fixture.componentRef.setInput('rows', [{
      ...playerRow('Alpha'),
      change: { score: 3.2, rank: 0 }
    }]);
    fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
    fixture.componentRef.setInput('cards', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.rank-change')).toBeNull();
    expect(fixture.nativeElement.querySelector('.score-metric').classList).toContain('score-gained');
    expect(fixture.nativeElement.querySelector('.score-tooltip')?.textContent?.trim())
      .toBe('+3.2 score since the last scan');
  });

  it('does not show a score indicator when the score is unchanged', () => {
    const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
    fixture.componentRef.setInput('rows', [{
      ...playerRow('Alpha'),
      change: { score: 0, rank: -2 }
    }]);
    fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
    fixture.componentRef.setInput('cards', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.score-tooltip')).toBeNull();
    expect(fixture.nativeElement.querySelector('.score-metric').classList).not.toContain('score-gained');
    expect(fixture.nativeElement.querySelector('.rank-change')?.textContent?.trim()).toBe('▼ 2');
  });

  it('marks a player who was absent from the previous scan as new', () => {
    const fixture = TestBed.createComponent(MythicPlusPlayersListComponent);
    fixture.componentRef.setInput('rows', [{ ...playerRow('Alpha'), newSinceLastScan: true }]);
    fixture.componentRef.setInput('dungeons', [dungeon, otherDungeon]);
    fixture.componentRef.setInput('cards', false);
    fixture.detectChanges();

    expect([...fixture.nativeElement.querySelectorAll('.player-new')].map((node: Element) => node.textContent?.trim()))
      .toEqual(['New', 'New']);
  });
});

describe('MythicPlusGuildsListComponent', () => {
  const best = {
    dungeon, week: 'fortified' as const, keyLevel: 15, timed: true, upgrades: 2, clearTime: '00:30:00', score: 150, raisedScore: false,
    weeks: [{ week: 'fortified' as const, keyLevel: 15, timed: true, points: 75, raisedScore: false }]
  };
  function guildRow(name: string, link?: string[]): GuildRow {
    return {
      key: `${name}|Evermoon`, rank: 1, name, realm: 'Evermoon', ...(link ? { link } : {}), score: 150, color: '#fff',
      runs: 12, timedRuns: 9, topKey: { dungeon, keyLevel: 17, upgrades: 1, clearTime: '00:37:00' }, bests: [best, undefined]
    };
  }
  const outlaws = guildRow('Outlaws', ['/mythic-plus', 'guild', 'evermoon', 'Outlaws']);

  function render(cards: boolean, rows: GuildRow[] = [outlaws, guildRow('Gone')], singleDungeon = false) {
    const fixture = TestBed.createComponent(MythicPlusGuildsListComponent);
    fixture.componentRef.setInput('rows', rows);
    fixture.componentRef.setInput('dungeons', singleDungeon ? [dungeon] : [dungeon, otherDungeon]);
    fixture.componentRef.setInput('singleDungeon', singleDungeon);
    fixture.componentRef.setInput('cards', cards);
    fixture.componentRef.setInput('emptyMessage', 'No guild runs recorded yet this season.');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const texts = (element: HTMLElement, selector: string) =>
    [...element.querySelectorAll(selector)].map(node => node.textContent?.replace(/\s+/g, ' ').trim());

  it('shows a column per dungeon, then the highest timed key, the guild runs and the score', () => {
    const element = render(false);

    expect(texts(element, 'thead th')).toEqual(['Rank', 'Guild', 'BRH', 'COS', 'Highest key', 'Runs', 'Score']);
    expect(texts(element, '.guild-row:first-child td')).toEqual([
      '1', 'OutlawsEvermoon', 'Fortified +15No Tyrannical key–', 'No Fortified key–No Tyrannical key–', '+17★ timed +1 in BRH', '12', '150'
    ]);
    expect(element.querySelector('.guild-row .col-runs')?.getAttribute('title')).toBe('9 of 12 guild runs in time');
  });

  it('says that a guild has timed no key together', () => {
    const element = render(false, [{ ...outlaws, topKey: undefined }]);

    expect(texts(element, 'td.col-top')).toEqual(['No key timed as a guild–']);
    expect(texts(element, 'td.col-top .no-value')).toEqual(['–']);
  });

  it('shows the best Fortified key, then the best Tyrannical key of each dungeon', () => {
    const bothWeeks = {
      ...best,
      weeks: [...best.weeks, { week: 'tyrannical' as const, keyLevel: 13, timed: false, points: 60, raisedScore: false }]
    };
    const element = render(false, [{ ...outlaws, bests: [bothWeeks, undefined] }]);
    const marked = (name: string) => texts(element, `td.col-best .week-key.${name}`);

    expect(texts(element, 'td.col-best .week-key'))
      .toEqual(['Fortified +15', 'Tyrannical +13 over time', 'No Fortified key–', 'No Tyrannical key–']);
    expect(marked('fortified')).toEqual(['Fortified +15', 'No Fortified key–']);
    expect(marked('tyrannical')).toEqual(['Tyrannical +13 over time', 'No Tyrannical key–']);
    expect(marked('over-time')).toEqual(['Tyrannical +13 over time']);
    expect(marked('missing')).toEqual(['No Fortified key–', 'No Tyrannical key–']);
    expect(element.querySelector('td.col-best')?.getAttribute('title'))
      .toBe('Black Rook Hold · Fortified +15 (75 points) · Tyrannical +13 over time (60 points)');
  });

  it('shows the best key and its time when one dungeon is picked', () => {
    const element = render(false, [outlaws], true);

    expect(texts(element, 'thead th')).toEqual(['Rank', 'Guild', 'Best key', 'Time', 'Highest key', 'Runs', 'Score']);
    expect(element.querySelector('.guild-row .col-time')?.textContent).toBe('00:30:00');
    expect(element.querySelector('.guild-row .top-dungeon')).toBeNull();
  });

  it('opens the guild page from a row or a card only when the guild has one', () => {
    for (const cards of [false, true]) {
      const element = render(cards);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const rows = element.querySelectorAll<HTMLElement>(cards ? '.guild-card' : '.guild-row');

      rows[1].click();
      expect(navigate).not.toHaveBeenCalled();
      rows[0].click();
      expect(navigate).toHaveBeenCalledWith(['/mythic-plus', 'guild', 'evermoon', 'Outlaws']);
      expect([...element.querySelectorAll('.guild-name')].map(name => name.getAttribute('href')))
        .toEqual(['/mythic-plus/guild/evermoon/Outlaws', null]);
      vi.restoreAllMocks();
    }
  });

  it('sums up a guild on a card with its highest key, runs and the dungeons it has run', () => {
    const element = render(true);

    expect(texts(element, 'li:first-child .card-stats > span')).toEqual(['Highest +17 BRH', '12 runs']);
    expect(texts(element, 'li:first-child .best-chip')).toEqual(['BRH +15']);
  });

  it('shows the empty message instead of an empty list', () => {
    expect(render(true, []).querySelector('.empty-cards')?.textContent).toBe('No guild runs recorded yet this season.');
    expect(render(false, []).querySelector('.empty-row td')?.getAttribute('colspan')).toBe('7');
  });
});

describe('MythicPlusWeekAffixesComponent', () => {
  it('gives each list its own tooltip ids, so a page can show several weeks', () => {
    const create = () => {
      const fixture = TestBed.createComponent(MythicPlusWeekAffixesComponent);
      fixture.componentRef.setInput('affixes', affixes);
      fixture.detectChanges();
      return fixture;
    };
    const first = create();
    const second = create();

    const ids = [first, second].flatMap(fixture =>
      [...fixture.nativeElement.querySelectorAll('[role=tooltip]')].map((tooltip: Element) => tooltip.id));
    expect(ids.length).toBe(4);
    expect(new Set(ids).size).toBe(4);

    const item: HTMLElement = first.nativeElement.querySelector('li');
    expect(item.getAttribute('aria-describedby')).toBe(first.nativeElement.querySelector('[role=tooltip]').id);
    expect(item.getAttribute('tabindex')).toBe('0');
  });
});
