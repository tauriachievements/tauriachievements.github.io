import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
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

@Component({ template: '' })
class BarePageComponent {}

describe('AppComponent giveaway badge', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the badge until the giveaway ends', () => {
    expect(render(new Date('2026-12-26T18:59:00+01:00')).querySelector('app-giveaway-badge')).not.toBeNull();
  });

  it('takes the badge away once the giveaway is over', () => {
    expect(render(new Date('2026-12-26T19:00:00+01:00')).querySelector('app-giveaway-badge')).toBeNull();
  });

  it('leaves it off the pages without the header', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T12:00:00+01:00'));
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'bare', component: BarePageComponent, data: { header: false } }])]
    });
    const fixture = TestBed.createComponent(AppComponent);
    await TestBed.inject(Router).navigateByUrl('/bare');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-giveaway-badge')).toBeNull();
  });
});
