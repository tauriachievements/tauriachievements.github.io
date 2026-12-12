import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppComponent } from './app.component';

function render(now: Date): HTMLElement {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(AppComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('AppComponent snow', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('lets it snow during the Christmas season', () => {
    expect(render(new Date(2026, 11, 20, 12)).querySelector('app-snowfall')).not.toBeNull();
  });

  it('keeps the sky clear the rest of the year', () => {
    expect(render(new Date(2026, 9, 22, 12)).querySelector('app-snowfall')).toBeNull();
  });
});
