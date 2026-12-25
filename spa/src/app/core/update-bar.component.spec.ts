import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAV_SECTIONS } from './nav-sections';
import { PageHeaderService } from './page-header';
import { UpdateBarComponent } from './update-bar.component';

@Component({ template: '' })
class BlankPageComponent {}

const routes: Routes = [
  ...NAV_SECTIONS.flatMap((section) => section.pages.map((page) => ({ path: page.path.slice(1), component: BlankPageComponent }))),
  { path: '**', component: BlankPageComponent }
];

const dialogMethods = ['showModal', 'close'] as const;
const nativeDialogMethods = dialogMethods.map((name) => Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name));

async function render(url: string): Promise<ComponentFixture<UpdateBarComponent>> {
  await TestBed.configureTestingModule({
    imports: [UpdateBarComponent],
    providers: [provideRouter(routes)]
  }).compileComponents();

  await TestBed.inject(Router).navigateByUrl(url);
  const fixture = TestBed.createComponent(UpdateBarComponent);
  fixture.detectChanges();
  return fixture;
}

function query<T extends Element>(fixture: ComponentFixture<UpdateBarComponent>, selector: string): T {
  return fixture.nativeElement.querySelector(selector) as T;
}

function openDrawer(fixture: ComponentFixture<UpdateBarComponent>): HTMLDialogElement {
  query<HTMLButtonElement>(fixture, '.site-menu-toggle').click();
  fixture.detectChanges();
  return query<HTMLDialogElement>(fixture, '.site-drawer');
}

function point(target: Element, type: 'pointerenter' | 'pointerleave', pointerType = 'mouse'): void {
  target.dispatchEvent(new PointerEvent(type, { pointerType }));
}

function openRaids(fixture: ComponentFixture<UpdateBarComponent>): HTMLElement {
  const raids = query<HTMLElement>(fixture, '[data-nav-section="raids"]');
  raids.querySelector<HTMLButtonElement>('.site-nav-trigger')!.click();
  fixture.detectChanges();
  return raids;
}

function groupButton(raids: HTMLElement, label: string): HTMLButtonElement {
  return Array.from(raids.querySelectorAll<HTMLButtonElement>('.site-nav-group'))
    .find((button) => button.textContent?.trim() === label)!;
}

function openFlyouts(raids: HTMLElement): string[][] {
  return Array.from(raids.querySelectorAll<HTMLElement>('.site-nav-flyout:not([hidden])'))
    .map((flyout) => Array.from(flyout.querySelectorAll('.site-nav-page')).map((link) => link.textContent!.trim()));
}

describe('UpdateBarComponent timestamp', () => {
  it('writes the date and time as one, the same as in its tooltip', async () => {
    const fixture = await render('/');
    TestBed.inject(PageHeaderService).show({}, { lastEdited: new Date('2026-12-25T20:41:00Z'), timeZone: '+0100', timeZoneLabel: 'CET' });
    fixture.detectChanges();

    expect(query(fixture, '.update-status-text').textContent?.replace(/\s+/g, ' ').trim()).toContain('25 Dec 2026, 21:41');
    expect(query(fixture, '.update-status').getAttribute('title')).toBe('Last updated: 25 Dec 2026, 21:41 CET');
  });
});

describe('UpdateBarComponent section groups', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the Raids groups with every flyout closed', async () => {
    const fixture = await render('/');
    const raids = openRaids(fixture);
    const groups = Array.from(raids.querySelectorAll('.site-nav-group')).map((button) => button.textContent!.trim());

    expect(groups).toEqual(['Logs & rankings', 'Analytics', 'Realm first race']);
    expect(openFlyouts(raids)).toEqual([]);
    expect(groupButton(raids, 'Analytics').getAttribute('aria-expanded')).toBe('false');
  });

  it('opens a group\'s pages beside it on a tap and closes them on a second tap', async () => {
    const fixture = await render('/');
    const raids = openRaids(fixture);
    const analytics = groupButton(raids, 'Analytics');

    analytics.click();
    fixture.detectChanges();
    expect(analytics.getAttribute('aria-expanded')).toBe('true');
    expect(openFlyouts(raids)).toEqual([['Raid statistics', 'Tier list', 'Damage & healing', 'Talent analytics', 'Trinket analytics', 'Trait analytics']]);

    analytics.click();
    fixture.detectChanges();
    expect(openFlyouts(raids)).toEqual([]);
  });

  it('opens a group under the mouse at once and keeps it open on the click that follows', async () => {
    const fixture = await render('/');
    const raids = openRaids(fixture);
    const races = groupButton(raids, 'Realm first race');

    point(races, 'pointerenter');
    fixture.detectChanges();
    expect(openFlyouts(raids)).toEqual([['Race to Trial of Valor', 'Race to Emerald Nightmare', 'Realm first history']]);

    races.click();
    fixture.detectChanges();
    expect(openFlyouts(raids)).toEqual([['Race to Trial of Valor', 'Race to Emerald Nightmare', 'Realm first history']]);
  });

  it('waits before switching groups, so a mouse crossing a group on its way to a flyout keeps it', async () => {
    const fixture = await render('/');
    const raids = openRaids(fixture);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    point(groupButton(raids, 'Logs & rankings'), 'pointerenter');
    point(groupButton(raids, 'Analytics'), 'pointerenter');
    vi.advanceTimersByTime(100);
    point(groupButton(raids, 'Analytics'), 'pointerleave');
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    expect(openFlyouts(raids)[0]).toContain('Raid logs');

    point(groupButton(raids, 'Realm first race'), 'pointerenter');
    vi.advanceTimersByTime(200);
    fixture.detectChanges();
    expect(openFlyouts(raids)).toEqual([['Race to Trial of Valor', 'Race to Emerald Nightmare', 'Realm first history']]);
  });

  it('marks the group that holds the current page', async () => {
    const fixture = await render('/raid-logs/talents');
    const raids = openRaids(fixture);
    const current = Array.from(raids.querySelectorAll('.site-nav-group.is-current')).map((button) => button.textContent!.trim());

    expect(current).toEqual(['Analytics']);
  });

  it('closes the open group with the menu', async () => {
    const fixture = await render('/');
    const raids = openRaids(fixture);
    groupButton(raids, 'Analytics').click();
    fixture.detectChanges();

    raids.querySelector<HTMLButtonElement>('.site-nav-trigger')!.click();
    fixture.detectChanges();
    openRaids(fixture);

    expect(openFlyouts(raids)).toEqual([]);
  });

  it('names the groups in the drawer under Raids', async () => {
    const fixture = await render('/');
    const raids = Array.from(fixture.nativeElement.querySelectorAll('.site-drawer-section') as NodeListOf<HTMLElement>)
      .find((section) => section.querySelector('.site-drawer-heading')?.textContent?.includes('Raids'))!;
    const subheadings = Array.from(raids.querySelectorAll('.site-drawer-subheading')).map((heading) => heading.textContent!.trim());

    expect(subheadings).toEqual(['Logs & rankings', 'Analytics', 'Realm first race']);
    expect(raids.querySelectorAll('.site-drawer-page')).toHaveLength(13);
    expect(fixture.nativeElement.querySelectorAll('.site-drawer-subheading')).toHaveLength(3);
  });
});

describe('UpdateBarComponent drawer', () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  afterEach(() => {
    dialogMethods.forEach((name, index) => {
      const native = nativeDialogMethods[index];
      if (native) {
        Object.defineProperty(HTMLDialogElement.prototype, name, native);
      } else {
        delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>)[name];
      }
    });
  });

  it('labels the menu button with the current page', async () => {
    const fixture = await render('/raid-logs/leaderboard');
    const toggle = query<HTMLButtonElement>(fixture, '.site-menu-toggle');

    expect(toggle.textContent).toContain('Character rankings');
    expect(toggle.getAttribute('aria-label')).toBe('Menu: Character rankings');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('labels the menu button with the page being opened before the first navigation ends', async () => {
    await TestBed.configureTestingModule({
      imports: [UpdateBarComponent],
      providers: [provideRouter(routes), provideLocationMocks()]
    }).compileComponents();
    TestBed.inject(Location).go('/raid-logs/leaderboard?difficulty=mythic');

    const fixture = TestBed.createComponent(UpdateBarComponent);
    fixture.detectChanges();

    expect(TestBed.inject(Router).navigated).toBe(false);
    expect(query<HTMLButtonElement>(fixture, '.site-menu-toggle').textContent).toContain('Character rankings');
  });

  it('reads just "Menu" on a page outside the navigation', async () => {
    const fixture = await render('/endless-9f4c446e-5fef-4265-b4c6-2fc5d61e5e59');
    const toggle = query<HTMLButtonElement>(fixture, '.site-menu-toggle');

    expect(toggle.textContent?.trim()).toBe('Menu');
    expect(toggle.hasAttribute('aria-label')).toBe(false);
  });

  it('names the giveaway Giveaway in the bar and Christmas giveaway in the menu', async () => {
    const fixture = await render('/christmas-giveaway');
    const tab = query<HTMLAnchorElement>(fixture, '[data-nav-section="christmas-giveaway"] a.site-nav-trigger');
    const drawer = openDrawer(fixture);

    expect(tab.textContent?.trim()).toBe('Giveaway');
    expect(tab.getAttribute('aria-current')).toBe('page');
    expect(query(fixture, '.site-menu-label').textContent?.trim()).toBe('Christmas giveaway');
    expect(drawer.querySelector('.site-drawer-nav [aria-current="page"]')?.textContent).toContain('Christmas giveaway');
  });

  it('opens with every page listed and only the current one marked', async () => {
    const fixture = await render('/mythic-plus/stats');
    const drawer = openDrawer(fixture);
    const current = drawer.querySelectorAll('.site-drawer-nav [aria-current="page"]');

    expect(drawer.open).toBe(true);
    expect(query(fixture, '.site-menu-toggle').getAttribute('aria-expanded')).toBe('true');
    expect(drawer.querySelectorAll('.site-drawer-page')).toHaveLength(33);
    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain('Statistics');
  });

  it('names every section and page in plain text, without emoji', async () => {
    const fixture = await render('/mythic-plus/stats');
    const drawer = openDrawer(fixture);
    const emoji = /\p{Extended_Pictographic}/u;

    expect(query(fixture, '.site-bar').textContent).not.toMatch(emoji);
    expect(drawer.textContent).not.toMatch(emoji);
  });

  it('shows a page tag beside its name', async () => {
    const fixture = await render('/');
    const drawer = openDrawer(fixture);
    const apChestLooters = Array.from(drawer.querySelectorAll('.site-drawer-page'))
      .find((link) => link.textContent?.includes('AP chest looters'));

    expect(apChestLooters?.querySelector('.site-drawer-tag')?.textContent).toBe('Archive');
  });

  it('opens Raid statistics, Tier list, Talent analytics and Trinket analytics on Mythic from both menus', async () => {
    const fixture = await render('/');
    const hrefs = (selector: string) => Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLAnchorElement>)
      .map((link) => link.getAttribute('href'))
      .filter((href) => href?.startsWith('/raid-logs/'));

    for (const selector of ['.site-nav-page', '.site-drawer-page']) {
      expect(hrefs(selector)).toContain('/raid-logs/stats?difficulty=mythic');
      expect(hrefs(selector)).toContain('/raid-logs/talents?difficulty=mythic');
      expect(hrefs(selector)).toContain('/raid-logs/trinkets?difficulty=mythic');
      expect(hrefs(selector)).toContain('/raid-logs/tier-list?difficulty=mythic');
      expect(hrefs(selector)).toContain('/raid-logs/guilds');
      expect(hrefs(selector)).toContain('/raid-logs/traits');
    }
  });

  it('closes when a page is picked', async () => {
    const fixture = await render('/');
    const drawer = openDrawer(fixture);

    drawer.querySelector<HTMLAnchorElement>('.site-drawer-page:not(.is-current)')!.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(drawer.open).toBe(false);
    expect(query(fixture, '.site-menu-toggle').getAttribute('aria-expanded')).toBe('false');
  });

  it('closes on a backdrop click but not on a click inside the drawer', async () => {
    const fixture = await render('/');
    const drawer = openDrawer(fixture);

    drawer.querySelector<HTMLElement>('.site-drawer-head')!.click();
    fixture.detectChanges();
    expect(drawer.open).toBe(true);

    drawer.click();
    fixture.detectChanges();
    expect(drawer.open).toBe(false);
  });
});

describe('UpdateBarComponent at Christmas', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function renderOn(now: Date): Promise<ComponentFixture<UpdateBarComponent>> {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    return render('/');
  }

  it('hangs lights along the header and puts a tree beside the timestamp and the page name', async () => {
    const fixture = await renderOn(new Date(2026, 11, 20, 12));

    expect(query(fixture, '.update-bar .xmas-lights')).not.toBeNull();
    expect(query(fixture, '.update-bar-status .xmas-tree')).not.toBeNull();
    expect(query(fixture, '.site-menu-toggle .xmas-tree')).not.toBeNull();
  });

  it('puts a Santa hat on both Support buttons', async () => {
    const fixture = await renderOn(new Date(2026, 11, 20, 12));

    expect(query(fixture, '.update-bar-actions .support-link .santa-hat')).not.toBeNull();
    expect(query(fixture, '.site-drawer-foot .support-link .santa-hat')).not.toBeNull();
  });

  it('keeps the decorations out of screen readers and out of the Support button\'s name', async () => {
    const fixture = await renderOn(new Date(2026, 11, 20, 12));
    const decorations = Array.from(fixture.nativeElement.querySelectorAll('.xmas-lights, .xmas-tree, .santa-hat')) as Element[];

    expect(decorations.length).toBeGreaterThan(0);
    expect(decorations.every((decoration) => decoration.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(query(fixture, '.update-bar-actions .support-link').textContent!.trim()).toBe('Support');
  });

  it('takes every decoration down after the season', async () => {
    const fixture = await renderOn(new Date(2026, 9, 22, 12));

    expect(fixture.nativeElement.querySelectorAll('.xmas-lights, .xmas-tree, .santa-hat')).toHaveLength(0);
  });
});
