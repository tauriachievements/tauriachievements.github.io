import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MythicPlusDungeonFile, MythicPlusIndex } from './mythic-plus';
import { MythicPlusTierListPageComponent } from './mythic-plus-tier-list-page.component';
import { DataFileService } from '../../core/data-file.service';

const index: MythicPlusIndex = {
  version: 1,
  tables: 'aaaaaaaaaaaa',
  generatedAt: '2026-10-15T06:00:00Z',
  season: { id: 'legion-s1', name: 'Season 1 - Patch 7.0.3', raid: 'Emerald Nightmare', startDate: '2026-09-16' },
  dungeons: [
    { id: 'nl', challengeId: 206, shortName: 'NL', name: "Neltharion's Lair", timerSeconds: 1980, icon: 'nl.png', runCount: 2, bestScore: 160 }
  ],
  affixes: [],
  specs: [{ class: 6, name: 'Unholy', role: 'dps' }, { class: 6, name: 'Blood', role: 'tank' }, { class: 11, name: 'Restoration', role: 'healer' }],
  players: [['Dksmus', 'Evermoon', '', 6, 1, 0], ['Tanky', 'Evermoon', '', 6, 1, 0], ['Leafy', 'Tauri', '', 11, 4, 1]]
};

class FakeDataFiles {
  fetches = 0;

  getJson<T>(): Observable<T> {
    return of(index as T);
  }

  fetchJson<T>(): Observable<T> {
    this.fetches++;
    const completedAt = Date.parse('2026-10-14T18:00:00Z') / 1000;
    const file: MythicPlusDungeonFile = {
      version: 1,
      dungeon: 'nl',
      tables: index.tables,
      runs: [
        [16, 1500000, completedAt, 160, [9, 7, 13], [[0, 0], [1, 1]]],
        [8, 1500000, completedAt + 60, 110, [9], [[2, 2]]]
      ]
    };
    return of(file as T);
  }

  refresh(): void {}
}

async function open(url: string) {
  const dataFiles = new FakeDataFiles();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'mythic-plus/tier-list', component: MythicPlusTierListPageComponent }]),
      { provide: DataFileService, useValue: dataFiles }
    ]
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl(url, MythicPlusTierListPageComponent);
  harness.detectChanges();
  return { harness, page, dataFiles, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
}

const levelButtons = (element: HTMLElement) => [...element.querySelectorAll<HTMLButtonElement>('.key-levels button')];
const pressed = (element: HTMLElement) => levelButtons(element).find(button => button.getAttribute('aria-pressed') === 'true')?.textContent?.trim();
const specLinks = (element: HTMLElement) => [...element.querySelectorAll<HTMLAnchorElement>('a.tier-spec')].map(link => link.getAttribute('href'));

describe('MythicPlusTierListPageComponent', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: media.includes('prefers-reduced-motion: reduce'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("ranks every key of the season by default, each spec linking to the leaderboard's players of that spec, with no This week toggle", async () => {
    const { element } = await open('/mythic-plus/tier-list');

    expect(element.querySelector('#mythicPlusSeasonTrigger .trigger-current')?.textContent?.trim()).toBe('Season 1 - Patch 7.0.3');
    expect(element.querySelector('.week-toggle')).toBeNull();
    expect(levelButtons(element).map(button => button.textContent?.trim())).toEqual(['All keys', '+5', '+10', '+15']);
    expect(pressed(element)).toBe('All keys');
    expect(specLinks(element)).toEqual([
      '/mythic-plus?view=players&class=6&spec=Unholy',
      '/mythic-plus?view=players&class=11&spec=Restoration',
      '/mythic-plus?view=players&class=6&spec=Blood'
    ]);
  });

  it('reads the key level from the URL, scores only the keys at or above it, and writes the switch back to the URL', async () => {
    const { harness, element, location } = await open('/mythic-plus/tier-list?level=10');

    expect(pressed(element)).toBe('+10');
    expect(specLinks(element)).not.toContain('/mythic-plus?view=players&class=11&spec=Restoration');
    expect(element.querySelector('.healer .empty-note')?.textContent?.trim()).toBe('No Heal scores were logged on keys +10 and higher.');

    levelButtons(element).find(button => button.textContent?.trim() === '+15')?.click();
    harness.detectChanges();
    expect(location.path()).toBe('/mythic-plus/tier-list?level=15');
    expect(specLinks(element)).toEqual([
      '/mythic-plus?view=players&class=6&spec=Unholy',
      '/mythic-plus?view=players&class=6&spec=Blood'
    ]);

    levelButtons(element)[0].click();
    harness.detectChanges();
    expect(location.path()).toBe('/mythic-plus/tier-list');
    expect(specLinks(element)).toHaveLength(3);
  });

  it('reads a key level the switch no longer offers as every key', async () => {
    const { element } = await open('/mythic-plus/tier-list?level=20');

    expect(pressed(element)).toBe('All keys');
    expect(specLinks(element)).toHaveLength(3);
  });

  it('opens the Season 2 waiting room without downloading a dungeon file', async () => {
    const { element, dataFiles } = await open('/mythic-plus/tier-list?season=legion-s2');

    expect(element.querySelector('app-mythic-plus-season-waiting h2')?.textContent).toContain('Season 2 - Patch 7.1.0');
    expect(element.querySelector('app-spec-tier-list')).toBeNull();
    expect(element.querySelector('.key-levels')).toBeNull();
    expect(dataFiles.fetches).toBe(0);
  });
});
