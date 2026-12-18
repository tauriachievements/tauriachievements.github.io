import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { DataFileService } from '../../core/data-file.service';
import { characterMatcher } from '../../core/page-links';
import { ArenaCharacterData, ArenaDataGame, arenaCharacterFile } from './arena-character';
import { ArenaCharacterPageComponent } from './arena-character-page.component';
import { ArenaLadderFile, ArenaPlayer } from './arena-games';

function game(matchId: number, teamSize: 2 | 3, won: boolean): ArenaDataGame {
  return [
    matchId, teamSize, 1790000000 + matchId * 600, 150, 572, won ? 1 : 0,
    267, 1800, won ? 12 : -10, 1850, 5, 1000000, 300000, 900000, 1, won ? 0 : 1,
    teamSize === 3 ? [[1, 65, 1800, 200000, 900000, 0], [3, 256, 1800, 100000, 600000, 0]] : [[1, 65, 1800, 200000, 900000, 0]],
    [[2, 71, 1900, 1500000, 0, won ? 0 : 1]]
  ];
}

function characterData(games: readonly ArenaDataGame[]): ArenaCharacterData {
  return {
    v: 1,
    seasonStart: '2026-09-16T00:00:00+02:00',
    scannedAt: '2026-11-08T00:47:37.310Z',
    maps: { 572: 'Ruins of Lordaeron' },
    players: [
      ['Diaara', 'Evermoon', 9, 8, 1, 1, 'Endless'],
      ['Zbafromtemu', 'Evermoon', 2, 6, 1, 1, 'Endless'],
      ['Heaven', 'Tauri', 1, 6, 1, 1, ''],
      ['Third', 'Evermoon', 5, 1, 0, 0, '']
    ],
    characters: [[0, games]]
  };
}

function ladderPlayer(name: string, rating: number, overrides: Partial<ArenaPlayer> = {}): ArenaPlayer {
  return {
    guid: rating, realm: 'Evermoon', name, class: 9, race: 8, gender: 1, faction: 1, guild: 'Endless', spec: 267,
    games: 218, wins: 164, weekGames: 25, weekWins: 22, rating, peakRating: rating + 19, weekPeakRating: rating,
    ...overrides
  };
}

function ladder(bracket: '2v2' | '3v3'): ArenaLadderFile {
  return {
    version: 2,
    bracket,
    seasonStart: '2026-09-16T00:00:00+02:00',
    generatedAt: '2026-11-08T06:06:01Z',
    players: [ladderPlayer('Top', 2700), ladderPlayer('Diaara', bracket === '2v2' ? 2561 : 1915)]
  };
}

async function render(url: string, games: readonly ArenaDataGame[] | undefined) {
  const diaaraFile = arenaCharacterFile('Evermoon', 'Diaara');
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ matcher: characterMatcher('pvp'), component: ArenaCharacterPageComponent }]),
      {
        provide: DataFileService,
        useValue: {
          getJson: (path: string) => {
            if (path === 'arena-ladder-2v2.json' || path === 'arena-ladder-3v3.json') {
              return of(ladder(path.includes('3v3') ? '3v3' : '2v2'));
            }
            return path === diaaraFile && games
              ? of(characterData(games))
              : throwError(() => new HttpErrorResponse({ status: 404, url: path }));
          }
        }
      }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, ArenaCharacterPageComponent);
  harness.detectChanges();
  await harness.fixture.whenStable();
  harness.detectChanges();
  return { harness, element: harness.routeNativeElement as HTMLElement };
}

describe('ArenaCharacterPageComponent', () => {
  it('shows the profile tabs with PvP picked, also for a character without games', async () => {
    const { element } = await render('/nobody-evermoon/pvp', undefined);

    expect(element.querySelector('app-character-tabs a')?.getAttribute('href')).toBe('/nobody-evermoon');
    expect(element.querySelector('app-character-tabs a[aria-current="page"]')?.textContent?.trim()).toBe('PvP');
  });

  it('shows the profile from the character file and the ladder', async () => {
    const { element } = await render('/diaara-evermoon/pvp', [game(1, 2, true), game(2, 2, false), game(3, 2, true)]);

    expect(element.querySelector('h1')?.textContent?.trim()).toBe('Diaara');
    expect(element.querySelector('.tiles')?.textContent).toContain('2,561');
    expect(element.querySelector('.tiles')?.textContent).toContain('#2');
    expect(element.querySelector('app-arena-people-list')?.textContent).toContain('Zbafromtemu');
    expect(element.querySelectorAll('app-arena-character-matches .match')).toHaveLength(3);
    expect(element.querySelector('app-arena-character-matches .match .outcome')?.textContent?.trim()).toBe('Win');
  });

  it('opens the bracket with more recorded games and writes a switch to the URL', async () => {
    const { harness, element } = await render('/diaara-evermoon/pvp', [game(1, 2, true), game(2, 3, true), game(3, 3, false)]);
    const location = TestBed.inject(Location);

    expect(element.querySelector('.bracket-switch .active')?.textContent).toContain('3v3');
    expect(element.querySelector('.tiles')?.textContent).toContain('1,915');
    expect(element.querySelector('.teams')?.textContent).toContain('Third');

    const twoVersusTwo = [...element.querySelectorAll<HTMLButtonElement>('.bracket-switch button')].find(button => button.textContent?.includes('2v2'));
    twoVersusTwo?.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(location.path()).toBe('/diaara-evermoon/pvp?bracket=2v2');
    expect(element.querySelector('.tiles')?.textContent).toContain('2,561');
  });

  it('shows how each of the character\'s comps did against each enemy comp', async () => {
    const { element } = await render('/diaara-evermoon/pvp', [game(1, 2, true), game(2, 2, false), game(3, 2, true)]);
    const group = element.querySelector('.matchups .matchup-group');

    expect(group?.querySelector('.matchup-comp')?.textContent).toContain('Holy Paladin + Destruction Warlock');
    expect(group?.querySelector('.matchup-comp')?.textContent).toContain('2–1');
    expect(group?.querySelector('.lengths')?.textContent).toContain('Wins last 2:30 on average, losses 2:30');
    expect(group?.querySelector('app-arena-win-rate-list')?.textContent).toContain('Arms Warrior');
    expect(group?.querySelector('app-arena-win-rate-list .details')?.textContent).toContain('damage 1.2M vs 1.5M');
  });

  it('writes the address in its canonical lower case', async () => {
    await render('/DIAARA-Evermoon/pvp', [game(1, 2, true)]);

    expect(TestBed.inject(Location).path()).toBe('/diaara-evermoon/pvp');
  });

  it('says so when nobody by that name has played rated arena this season', async () => {
    const { element } = await render('/nobody-evermoon/pvp', undefined);

    expect(element.querySelector('.notice')?.textContent).toContain('No rated arena games recorded for Nobody on Evermoon this season.');
  });
});
