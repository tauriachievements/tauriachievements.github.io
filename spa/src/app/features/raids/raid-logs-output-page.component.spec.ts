import { Location } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RaidLogsDataService } from './raid-logs-data.service';
import { RaidLogsOutputPageComponent } from './raid-logs-output-page.component';
import { index, kills } from './raid-logs.fixture';
import { RaidDifficulty, RaidLogsIndex } from './raid-logs.types';

class FakeRaidLogs {
  readonly lastDifficulty = signal<string | undefined>(undefined);
  readonly loaded: string[] = [];

  index() {
    return of(index);
  }

  difficultyKills(_: RaidLogsIndex, difficulty: RaidDifficulty) {
    this.loaded.push(difficulty.slug);
    return of(difficulty.slug === 'mythic' ? kills : []);
  }
}

async function open(url: string) {
  const data = new FakeRaidLogs();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'raid-logs/damage-healing', component: RaidLogsOutputPageComponent }]),
      { provide: RaidLogsDataService, useValue: data }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  harness.detectChanges();
  return { harness, data, element: harness.routeNativeElement as HTMLElement };
}

const charts = (element: HTMLElement) => [...element.querySelectorAll('.output-chart')].map(chart => [
  chart.querySelector('h3')!.textContent,
  [...chart.querySelectorAll('.name')].map(name => name.textContent)
]);

describe('RaidLogsOutputPageComponent', () => {
  it('shows damage first, then healing and tank damage', async () => {
    const { element } = await open('/raid-logs/damage-healing?difficulty=mythic');

    expect(charts(element)).toEqual([
      ['DPS', ['Fire Mage', 'Frost Mage']],
      ['Healing', ['Holy Paladin']],
      ['Tank DPS', ['Protection Paladin']]
    ]);
  });

  it('loads the picked difficulty, keeps it in the URL and says when nothing was logged', async () => {
    const { harness, data, element } = await open('/raid-logs/damage-healing');
    const heroic = [...element.querySelectorAll<HTMLButtonElement>('app-raid-difficulty-switch button')]
      .find(button => /HC|Heroic/.test(button.textContent!))!;
    heroic.click();
    harness.detectChanges();

    expect(data.loaded).toEqual(['mythic', 'heroic']);
    expect(TestBed.inject(Location).path()).toBe('/raid-logs/damage-healing?difficulty=heroic');
    expect([...element.querySelectorAll('.empty-note')].map(note => note.textContent)).toEqual([
      'No DPS was logged on Heroic.', 'No Healing was logged on Heroic.', 'No Tank DPS was logged on Heroic.'
    ]);
  });
});
