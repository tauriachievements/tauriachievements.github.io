import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { DataFileService } from '../../core/data-file.service';
import { characterMatcher } from '../../core/page-links';
import { CharacterOverviewPageComponent } from './character-overview-page.component';
import { CharacterSummary, CharacterSummaryFile, characterSummaryFile } from './character-summary';

const xyhop: CharacterSummary = {
  name: 'Xyhop',
  realm: 'Evermoon',
  classId: 5,
  race: 10,
  gender: 1,
  guild: 'Competence Optional',
  ladder: { points: 20685, rank: 9, ranked: 212605 },
  raid: { kills: { heroic: 7, mythic: 3 }, difficulty: 'mythic', role: 'dps', score: 4541, rank: 56, ranked: 1863 },
  mythicPlus: { score: 1324.9, rank: 356, ranked: 19097, realmRank: 319, realmRanked: 17179, key: { level: 17, dungeon: 'dht', timed: true } },
  arena: { '2v2': { rating: 1177, rank: 413, ranked: 1097, wins: 14, games: 40 } }
};

function bucket(characters: readonly CharacterSummary[]): CharacterSummaryFile {
  return {
    v: 1,
    generatedAt: '2026-12-18T11:50:50Z',
    raid: {
      name: 'The Emerald Nightmare',
      bosses: 7,
      difficulties: [{ slug: 'mythic', name: 'Mythic', shortName: 'M' }, { slug: 'heroic', name: 'Heroic', shortName: 'HC' }]
    },
    season: { name: 'Season 1 - Patch 7.0.3' },
    dungeons: { dht: 'Darkheart Thicket' },
    characters
  };
}

async function open(url: string, load: (path: string) => Observable<CharacterSummaryFile>) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ matcher: characterMatcher(), component: CharacterOverviewPageComponent }]),
      { provide: DataFileService, useValue: { getJson: load } }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, CharacterOverviewPageComponent);
  harness.detectChanges();
  return harness.routeNativeElement as HTMLElement;
}

function text(element: HTMLElement, selector: string): string {
  return (element.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('CharacterOverviewPageComponent', () => {
  it('loads only the character\'s own bucket and sums up every section', async () => {
    const asked: string[] = [];
    const element = await open('/xyhop-evermoon', path => {
      asked.push(path);
      return of(bucket([xyhop]));
    });

    expect(asked).toEqual([characterSummaryFile('Evermoon', 'Xyhop')]);
    expect(text(element, 'h1')).toBe('Xyhop');
    expect(text(element, '.identity')).toContain('Blood Elf Priest');
    expect(text(element, '.identity')).toContain('<Competence Optional>');
    expect(text(element, '.ladder')).toBe('20,685 achievement points · #9 on the ladder');
    expect(text(element, '.raids')).toContain('Mythic 3/7');
    expect(text(element, '.raids')).toContain('Heroic 7/7');
    expect(text(element, '.raids')).toContain('Mythic DPS score 4,541 #56 of 1,863');
    expect(text(element, '.mythic-plus')).toContain('1,324.9');
    expect(text(element, '.mythic-plus')).toContain('#356 of 19,097 · #319 on Evermoon');
    expect(text(element, '.mythic-plus')).toContain('Best key +17 Darkheart Thicket');
    expect(text(element, '.pvp')).toContain('2v2 1,177 #413 of 1,097 14–26');
  });

  it('opens every section from its card and from the tabs', async () => {
    const element = await open('/xyhop-evermoon', () => of(bucket([xyhop])));

    expect([...element.querySelectorAll('.section-link')].map(link => link.getAttribute('href')))
      .toEqual(['/xyhop-evermoon/raids', '/xyhop-evermoon/mythic-plus', '/xyhop-evermoon/pvp']);
    expect(element.querySelector('app-character-tabs a[aria-current="page"]')?.textContent?.trim()).toBe('Overview');
  });

  it('says so in a section the character has nothing in', async () => {
    const element = await open('/xyhop-evermoon', () => of(bucket([{ ...xyhop, raid: undefined, mythicPlus: undefined, arena: undefined }])));

    expect(text(element, '.raids')).toContain('No kills in the raid logs.');
    expect(text(element, '.mythic-plus')).toContain('No Mythic+ runs this season.');
    expect(text(element, '.pvp')).toContain('Not on the rated arena ladders.');
  });

  it('keeps the tabs for a character with no records, so the sections can still be looked at', async () => {
    const element = await open('/nobody-tauri', () => throwError(() => new HttpErrorResponse({ status: 404 })));

    expect(text(element, '.not-found')).toBe('No raid, Mythic+ or arena records for Nobody on Tauri.');
    expect(element.querySelectorAll('app-character-tabs a').length).toBe(4);
  });

  it('offers a retry when the file fails to load', async () => {
    const element = await open('/xyhop-evermoon', () => throwError(() => new HttpErrorResponse({ status: 500 })));

    expect(text(element, 'app-load-state')).toContain('The character could not be loaded.');
  });
});
