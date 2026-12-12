import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BackToTopButtonComponent } from './back-to-top-button.component';

function renderOn(now: Date): HTMLButtonElement {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(now);
  const fixture = TestBed.createComponent(BackToTopButtonComponent);
  fixture.detectChanges();
  return fixture.nativeElement.querySelector('.back-to-top') as HTMLButtonElement;
}

describe('BackToTopButtonComponent', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('turns into a Christmas bauble during the season', () => {
    expect(renderOn(new Date(2026, 11, 20, 12)).classList).toContain('is-bauble');
  });

  it('is the plain button the rest of the year', () => {
    expect(renderOn(new Date(2026, 9, 22, 12)).classList).not.toContain('is-bauble');
  });

  it('keeps its name whatever it looks like', () => {
    expect(renderOn(new Date(2026, 11, 20, 12)).getAttribute('aria-label')).toBe('Back to top');
  });
});
