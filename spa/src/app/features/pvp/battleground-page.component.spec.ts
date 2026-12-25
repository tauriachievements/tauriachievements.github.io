import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { BattlegroundPageComponent } from './battleground-page.component';
import { BattlegroundsService } from './battlegrounds.service';

async function renderPage() {
  await TestBed.configureTestingModule({
    imports: [BattlegroundPageComponent],
    providers: [
      provideRouter([]),
      {
        provide: BattlegroundsService,
        useValue: {
          getBattlegrounds: () => of({
            version: 1,
            era: 'legion',
            names: ['Warsong Gulch'],
            days: [
              ['2026-07-15', [0, 540, 600]],
              ['2026-07-16', [0, 540, 600]]
            ]
          }),
          getCollectorState: () => of({ lastScanUtc: '2026-07-16T09:00:00Z' })
        }
      }
    ]
  }).compileComponents();

  const fixture = TestBed.createComponent(BattlegroundPageComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('BattlegroundPageComponent', () => {
  it('renders the timeline dropdown without a dependency injection error', async () => {
    const fixture = await renderPage();

    expect(fixture.nativeElement.querySelector('app-filter-dropdown')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Legion');
  });

  it('lets the date picker reach and open on the newest day in the data', async () => {
    const fixture = await renderPage();
    const dateInput: HTMLInputElement = fixture.nativeElement.querySelector('input[type="date"]');

    expect(dateInput.getAttribute('min')).toBe('2026-07-15');
    expect(dateInput.getAttribute('max')).toBe('2026-07-16');
    expect(fixture.componentInstance.selectedDay()).toBe('2026-07-16');
  });

  it('shows the number alone beside a battleground, since its group already says starts', async () => {
    const fixture = await renderPage();
    const rows: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('.bg-count-row')];

    expect(rows.slice(0, 2).map(row => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Warsong Gulch 1',
      'Silvershard Mines 0'
    ]);
  });

  it('counts a single start in the singular in the start times dialog', async () => {
    const fixture = await renderPage();
    fixture.nativeElement.querySelector('.bg-count-row').click();
    fixture.detectChanges();
    const dialog: HTMLElement = fixture.nativeElement.querySelector('.bg-start-modal');

    expect(dialog.textContent).toContain('1 start on Jul 16, 2026');
    expect(dialog.querySelector('.bg-start-group-heading small')?.textContent).toBe('1 start');
  });
});
