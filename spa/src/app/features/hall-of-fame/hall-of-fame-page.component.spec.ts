import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { DataFileService } from '../../core/data-file.service';
import { HALL_OF_FAME_FILE, HallOfFameFile, HallOfFameSeason } from './hall-of-fame';
import { HallOfFamePageComponent } from './hall-of-fame-page.component';

const live: HallOfFameSeason = {
  id: 'legion-s2',
  name: 'Season 2 - Patch 7.1.0',
  startDate: '2027-01-18',
  generatedAt: '2027-02-01T10:00:00Z',
  mythicPlus: [{ spec: 581, champions: [{ name: 'Pashao', realm: 'Evermoon', guild: 'Skill Issue', classId: 12, score: 1800.4 }] }],
  raid: {
    name: 'The Emerald Nightmare',
    difficulty: 'Mythic',
    difficultySlug: 'mythic',
    fastestClear: {
      guild: { name: 'Outlaws', realm: 'Tauri', faction: 0 },
      clearMs: 3_650_400,
      wipes: 1,
      endedAt: '2026-11-20T21:30:00.000Z',
      log: { realm: 'Tauri', logId: 5120 }
    },
    bosses: [
      {
        name: 'Nythendra',
        portrait: 'assets/emerald-nightmare/01-nythendra.png',
        fastest: {
          guild: { name: 'Miracle', realm: 'Evermoon', faction: 1 },
          fightMs: 130_400,
          killedAt: '2026-11-18T20:05:00.000Z',
          log: { realm: 'Evermoon', logId: 777 }
        }
      },
      { name: 'Xavius', portrait: 'assets/emerald-nightmare/07-xavious.png' }
    ],
    specOrder: [581],
    champions: [{ spec: 581, champions: [{ name: 'Bea', realm: 'Tauri', guild: '', classId: 12, score: 6969 }] }]
  },
  arena: [
    { bracket: '2v2', title: 'Gladiator', holders: [{ name: 'Zerololq', realm: 'Evermoon', guild: '', classId: 6, spec: 251, rating: 2838, wins: 301, games: 334 }] },
    { bracket: '3v3', title: 'Season Gladiator', holders: [] }
  ]
};

const sealed: HallOfFameSeason = { ...live, id: 'legion-s1', name: 'Season 1 - Patch 7.0.3', startDate: '2026-09-16', sealedAt: '2027-01-17T20:00:00Z' };

const FILE: HallOfFameFile = { version: 1, seasons: [live, sealed] };

class FakeDataFiles {
  constructor(private readonly fails = false) {}

  getJson<T>(path: string): Observable<T> {
    if (this.fails || path !== HALL_OF_FAME_FILE) {
      return throwError(() => new Error('offline'));
    }
    return of(FILE as T);
  }
}

async function open(url: string, dataFiles = new FakeDataFiles()) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'hall-of-fame', component: HallOfFamePageComponent }]),
      { provide: DataFileService, useValue: dataFiles }
    ]
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl(url, HallOfFamePageComponent);
  harness.detectChanges();
  return { harness, page, element: harness.routeNativeElement as HTMLElement };
}

const texts = (element: HTMLElement, selector: string) =>
  Array.from(element.querySelectorAll(selector)).map(node => node.textContent!.trim());

describe('HallOfFamePageComponent', () => {
  it('opens the newest season with its Gladiators and a plaque for every spec', async () => {
    const { element } = await open('/hall-of-fame');

    expect(element.querySelector('.season-status')?.textContent).toContain('Season in progress');
    expect(texts(element, '.title-head h3')).toEqual(['Gladiator', 'Season Gladiator']);
    expect(texts(element, '.holder-name')).toEqual(['Zerololq']);
    expect(texts(element, '.title-season-gladiator .unclaimed')).toEqual(['Unclaimed']);
    expect(texts(element, '.section-heading')).toEqual(['Gladiators', 'Damage', 'Healers', 'Tanks', 'Fastest Guilds']);
    expect(element.querySelectorAll('.plaque')).toHaveLength(36);
  });

  it("shows a spec's Mythic+ and raid champions, linked to their pages, and Unclaimed where nobody holds it", async () => {
    const { element } = await open('/hall-of-fame');
    const plaques = Array.from(element.querySelectorAll<HTMLElement>('.plaque'));
    const vengeance = plaques.find(plaque => plaque.querySelector('h3')?.textContent === 'Vengeance')!;
    const arms = plaques.find(plaque => plaque.querySelector('h3')?.textContent === 'Arms')!;

    expect(texts(vengeance, '.champion-name')).toEqual(['Pashao', 'Bea']);
    expect(texts(vengeance, '.champion-score')).toEqual(['Score 1,800.4', 'Score 6,969']);
    expect(Array.from(vengeance.querySelectorAll('.champion-name')).map(link => link.getAttribute('href')))
      .toEqual(['/mythic-plus/character/evermoon/Pashao', '/raid-logs/character/tauri/Bea']);
    expect(texts(arms, '.champion')).toEqual(['Unclaimed', 'Unclaimed']);
  });

  it("shows the fastest guild clear and each boss's fastest guild kill, linked to the run, the log and the guild", async () => {
    const { element } = await open('/hall-of-fame');
    const clear = element.querySelector<HTMLElement>('.clear-record')!;
    const bosses = Array.from(element.querySelectorAll<HTMLElement>('.boss-record'));

    expect(texts(clear, '.record-guild')).toEqual(['Outlaws']);
    expect(texts(clear, '.record-time')).toEqual(['Time 1:00:50']);
    expect(clear.querySelector('.record-time')?.getAttribute('href')).toBe('/raid-logs/run/tauri/5120');
    expect(clear.querySelector('.record-guild')?.getAttribute('href')).toBe('/raid-logs/guild/tauri/Outlaws?difficulty=mythic');
    expect(bosses.map(boss => boss.querySelector('h3')?.textContent?.trim())).toEqual(['Nythendra', 'Xavius']);
    expect(texts(bosses[0], '.record-guild')).toEqual(['Miracle']);
    expect(texts(bosses[0], '.record-time')).toEqual(['Time 2:10']);
    expect(bosses[0].querySelector('.record-time')?.getAttribute('href')).toBe('/raid-logs/log/evermoon/777');
    expect(texts(bosses[1], '.unclaimed')).toEqual(['Unclaimed']);
  });

  it('opens an older season from the address, and leaves the newest season out of it', async () => {
    const { harness, page, element } = await open('/hall-of-fame?season=legion-s1');

    expect(element.querySelector('.season-status')?.textContent).toContain('Final standings, sealed on 17 Jan 2027');

    page.pickSeason('legion-s2');
    harness.detectChanges();

    expect(TestBed.inject(Location).path()).toBe('/hall-of-fame');
    expect(element.querySelector('.season-status')?.textContent).toContain('Season in progress');
  });

  it('says so when the Hall of Fame cannot be loaded', async () => {
    const { element } = await open('/hall-of-fame', new FakeDataFiles(true));

    expect(element.textContent).toContain('The Hall of Fame could not be loaded.');
    expect(element.querySelector('.plaque')).toBeNull();
  });
});
