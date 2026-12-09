import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AchievementLadderComponent, SEARCH_DEBOUNCE_MS } from './ladder.component';
import { LadderPageStore } from './ladder-page.store';
import { LadderFilterState, LadderPlayerView } from './ladder.types';

class FakeLadderPageStore {
  readonly players = signal<LadderPlayerView[]>([]);
  readonly isLoading = signal(false);
  readonly syncMessage = signal('');
  readonly loadError = signal<string | undefined>(undefined);
  readonly lastEdited = signal<Date | undefined>(undefined);
  readonly hasSourcePlayers = computed(() => true);
  readonly isAwaitingCompleteDataset = computed(() => false);
  readonly isSearchingAllPlayers = signal(false);
  readonly loadedPlayerCount = signal(0);
  readonly totalPlayerCount = signal(0);
  readonly setFilterState = vi.fn<(state: LadderFilterState) => void>();
  readonly initialize = vi.fn();
  readonly syncData = vi.fn(async () => undefined);

  searches(): string[] {
    return this.setFilterState.mock.calls.map(([state]) => state.search);
  }
}

let store: FakeLadderPageStore;

async function open(url = '/') {
  store = new FakeLadderPageStore();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '', component: AchievementLadderComponent }]),
      provideLocationMocks()
    ]
  });
  TestBed.overrideComponent(AchievementLadderComponent, {
    set: { providers: [{ provide: LadderPageStore, useValue: store }] }
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, AchievementLadderComponent);
  harness.detectChanges();
  const element = harness.routeNativeElement as HTMLElement;
  const box = element.querySelector<HTMLInputElement>('#nameGuildSearch')!;
  const navigations: string[] = [];
  TestBed.inject(Router).events.subscribe((event) => {
    if (event instanceof NavigationStart) {
      navigations.push(event.url);
    }
  });

  const type = (text: string) => {
    box.value = text;
    box.dispatchEvent(new Event('input'));
    harness.detectChanges();
  };
  const pressEnter = () => {
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    harness.detectChanges();
  };
  const wait = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    harness.detectChanges();
  };

  return { harness, element, box, type, pressEnter, wait, navigations, location: TestBed.inject(Location) };
}

describe('AchievementLadderComponent search box', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps every key typed while an earlier search is being applied', async () => {
    const { box, type, wait } = await open();

    type('F');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    type('Fi');
    await wait(SEARCH_DEBOUNCE_MS);

    expect(box.value).toBe('Fi');
    expect(store.searches().at(-1)).toBe('Fi');
  });

  it('keeps the space typed before a pause', async () => {
    const { box, type, wait } = await open();

    type('Final ');
    await wait(SEARCH_DEBOUNCE_MS);

    expect(box.value).toBe('Final ');
    expect(store.searches().at(-1)).toBe('Final');
  });

  it('does not search between the keys of a reader typing a key every 300 ms', async () => {
    const { type, wait } = await open();

    type('F');
    await wait(300);
    type('Fi');
    await wait(300);
    type('Fin');
    await wait(300);

    expect(store.searches().filter((search) => search !== '')).toEqual([]);

    await wait(SEARCH_DEBOUNCE_MS);

    expect(store.searches().at(-1)).toBe('Fin');
    expect(store.searches()).not.toContain('Fi');
  });

  it('writes the search into the address without navigating, so the page keeps its scroll position', async () => {
    const { type, wait, navigations, location } = await open('/?sort=honorableKills');

    type('Final State');
    await wait(SEARCH_DEBOUNCE_MS);

    expect(location.path()).toBe('/?sort=honorableKills&search=Final%20State');
    expect(navigations).toEqual([]);
  });

  it('searches at once on Enter', async () => {
    const { type, pressEnter, location } = await open();

    type('Fin');
    pressEnter();

    expect(store.searches().at(-1)).toBe('Fin');
    expect(location.path()).toBe('/?search=Fin');
  });

  it('shows the whole ladder at once when the box is emptied', async () => {
    const { type, wait, location } = await open();

    type('Fin');
    await wait(SEARCH_DEBOUNCE_MS);
    type('');

    expect(store.searches().at(-1)).toBe('');
    expect(location.path()).toBe('/');
  });

  it('reads the search from the address bar', async () => {
    const { box } = await open('/?search=Final%20State');

    expect(box.value).toBe('Final State');
    expect(store.searches().at(-1)).toBe('Final State');
  });

  it('keeps the search when another filter changes', async () => {
    const { harness, type, wait, location } = await open();

    type('Fin');
    await wait(SEARCH_DEBOUNCE_MS);
    harness.routeDebugElement!.componentInstance.setSort('honorableKills');
    await wait(0);

    expect(location.path()).toBe('/?sort=honorableKills&search=Fin');
    expect(store.searches().at(-1)).toBe('Fin');
  });

  it('applies a search still being typed when another filter changes', async () => {
    const { harness, type, wait, location } = await open();

    type('Fin');
    harness.routeDebugElement!.componentInstance.setSort('honorableKills');
    await wait(SEARCH_DEBOUNCE_MS);

    expect(location.path()).toBe('/?sort=honorableKills&search=Fin');
    expect(store.searches().at(-1)).toBe('Fin');
  });

  it('empties the box when the ladder link opens the page again', async () => {
    const { harness, box, type, wait, location } = await open();

    type('Fin');
    await wait(SEARCH_DEBOUNCE_MS);
    await harness.navigateByUrl('/');
    await wait(SEARCH_DEBOUNCE_MS);

    expect(box.value).toBe('');
    expect(store.searches().at(-1)).toBe('');
    expect(location.path()).toBe('/');
  });

  it('empties the box on Reset', async () => {
    const { element, box, type, wait, location } = await open();

    type('Fin');
    await wait(SEARCH_DEBOUNCE_MS);
    element.querySelector<HTMLButtonElement>('.reset-button')!.click();
    await wait(SEARCH_DEBOUNCE_MS);

    expect(box.value).toBe('');
    expect(store.searches().at(-1)).toBe('');
    expect(location.path()).toBe('/');
  });
});
