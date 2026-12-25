import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RaidTraitRowEntry, RaidTraitsFile } from './raid-logs.types';
import { RaidLogsTraitsPageComponent } from './raid-logs-traits-page.component';
import { indexFile } from './raid-logs.fixture';
import { DataFileService } from '../../core/data-file.service';

const MEDIAN = 400_000;

function plantedRows(count: number): { players: RaidTraitsFile['players']; rows: RaidTraitRowEntry[] } {
  const players: RaidTraitsFile['players'] = [];
  const rows: RaidTraitRowEntry[] = [];
  for (let i = 0; i < count; i++) {
    const itemLevel = 860 + (i % 20);
    const traits = 20 + ((i * 7) % 30);
    players.push([`Mage${i}`, 'Tauri', 8]);
    rows.push([i, 63, 0, 1, itemLevel, traits, Math.round(MEDIAN * (1 + .01 * (itemLevel - 870) + .02 * (traits - 30))), MEDIAN, 'Tauri', 1000 + i, 1_765_000_000]);
  }
  return { players, rows };
}

function traitsFile(count: number): RaidTraitsFile {
  const planted = plantedRows(count);
  return {
    version: 1,
    bosses: ['nythendra'],
    difficulties: ['heroic', 'mythic'],
    players: [...planted.players, ['Light', 'Evermoon', 2]],
    rows: [...planted.rows, [count, 65, 0, 0, 870, 35, 300_000, 280_000, 'Tauri', 9, 1_765_000_000]]
  };
}

class FakeDataFiles {
  constructor(private readonly traits: RaidTraitsFile | null) {}

  fetchJson<T>(path: string): Observable<T> {
    if (path === 'raid-log-data/index.json') {
      return of(indexFile as T);
    }
    return path === 'assets/data/raid-traits.snapshot.json' && this.traits
      ? of(this.traits as T)
      : throwError(() => new Error(`No ${path}`));
  }

  refresh(): void {}
}

async function open(url: string, traits: RaidTraitsFile | null = traitsFile(70)) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'raid-logs/traits', component: RaidLogsTraitsPageComponent }]),
      provideLocationMocks(),
      { provide: DataFileService, useValue: new FakeDataFiles(traits) }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, RaidLogsTraitsPageComponent);
  harness.detectChanges();
  return { harness, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
}

function text(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('RaidLogsTraitsPageComponent', () => {
  it('opens on DPS over every difficulty with the exchange rate the kills give', async () => {
    const { element } = await open('/raid-logs/traits');

    expect(text(element.querySelector('.controls .page-name'))).toBe('DPS on every difficulty');
    expect(text(element.querySelector('.rate-headline'))).toBe('1 trait ≈ 2 item levels');
    expect(text(element.querySelector('.rate-lead'))).toContain('10 more traits meant +20% DPS');
    expect(text(element.querySelector('#traitSpecTrigger .trigger-current'))).toBe('All specs');
  });

  it('reads difficulty and role from the URL, leaving out a spec of another role', async () => {
    const { element } = await open('/raid-logs/traits?difficulty=heroic&role=healer&spec=63');

    expect(text(element.querySelector('.controls .page-name'))).toBe('Healers on Heroic');
    expect(text(element.querySelector('.rate-headline'))).toBe('Not enough kills with traits yet');
    expect(text(element.querySelector('#traitSpecTrigger .trigger-current'))).toBe('All specs');
  });

  it('writes the role to the URL without navigating, and Reset clears it', async () => {
    const { harness, element, location } = await open('/raid-logs/traits?spec=63');
    expect(text(element.querySelector('.controls .page-name'))).toBe('Fire Mage on every difficulty');

    [...element.querySelectorAll<HTMLButtonElement>('.role-switch button')].find(button => text(button) === 'Tanks')!.click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/traits?role=tank');
    expect(text(element.querySelector('.controls .page-name'))).toBe('Tanks on every difficulty');

    element.querySelector<HTMLButtonElement>('.filter-reset')!.click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/traits');
  });

  it('says so when no kill has traits yet', async () => {
    const { element } = await open('/raid-logs/traits', { version: 1, bosses: [], difficulties: [], players: [], rows: [] });

    expect(text(element.querySelector('.empty-note'))).toContain('No kills with traits here yet.');
    expect(element.querySelector('.rate-headline')).toBeNull();
  });

  it('offers a retry when the traits can\'t be loaded', async () => {
    const { element } = await open('/raid-logs/traits', null);

    expect(text(element)).toContain('The raid traits could not be loaded.');
  });
});
