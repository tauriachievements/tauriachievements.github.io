import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { GiveawayBadgeComponent } from './giveaway-badge.component';
import { DISCORD_INVITE_URL } from './nav-sections';

function renderBadge(): HTMLAnchorElement {
  const fixture = TestBed.createComponent(GiveawayBadgeComponent);
  fixture.detectChanges();
  return fixture.nativeElement.querySelector('a.giveaway-badge') as HTMLAnchorElement;
}

describe('GiveawayBadgeComponent', () => {
  it('opens the same Discord invite as the header, in a new tab', () => {
    const link = renderBadge();

    expect(link.getAttribute('href')).toBe(DISCORD_INVITE_URL);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('says Giveaway! above the mount', () => {
    const link = renderBadge();
    const label = link.querySelector('.giveaway-label');
    const mount = link.querySelector('img.giveaway-mount') as HTMLImageElement;

    expect(label?.textContent?.trim()).toBe('Giveaway!');
    expect(mount.getAttribute('src')).toBe('assets/giveaway-mount.webp');
    expect(label!.compareDocumentPosition(mount) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('tells screen readers where it leads', () => {
    const link = renderBadge();

    expect(link.getAttribute('aria-label')).toBe('Giveaway! Join our Discord server');
    expect(link.querySelector('img.giveaway-mount')?.getAttribute('alt')).toBe('');
  });
});
