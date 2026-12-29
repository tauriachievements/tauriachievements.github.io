import { Location } from '@angular/common';
import { provideLocationMocks } from '@angular/common/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RaidItemTooltipsFile, RaidLogsIndexFile, RaidLootDropEntry, RaidLootFile } from './raid-logs.types';
import { RaidLogsLootPageComponent } from './raid-logs-loot-page.component';
import { indexFile } from './raid-logs.fixture';
import { DataFileService } from '../../core/data-file.service';

const RING = 139236;
const BOOTS = 139200;
const RELIC = 139249;
const HISTORY = 138781;
const RUNE_RANK_1 = 139636;
const RUNE_RANK_2 = 137748;

const raidIndex: RaidLogsIndexFile = {
  ...indexFile,
  items: [
    [RING, 'Grubby Silver Ring', 4, 'ring'],
    [BOOTS, 'Tunnel Trudger Footguards', 4, 'boots'],
    [RELIC, 'Bioluminescent Mushroom', 4, 'mushroom'],
    [HISTORY, 'Brief History of the Aeons', 3, 'book'],
    [RUNE_RANK_1, 'Vantus Rune Technique: Nythendra', 1, 'scroll'],
    [RUNE_RANK_2, 'Vantus Rune Technique: Nythendra', 1, 'scroll']
  ]
};

const lootFile: RaidLootFile = {
  version: 1,
  bosses: ['nythendra', 'ilgynoth'],
  difficulties: ['heroic', 'mythic'],
  encounters: [
    [0, 0, 100, 2_000, 6, 'Tauri', 20],
    [0, 1, 10, 200, 5, 'Tauri', 10],
    [1, 0, 40, 800, 4, 'Tauri', 12]
  ],
  drops: [
    [0, RING, 20, 20, 1, 'Tauri', 21, 'Tauri', 22, 1_765_000_000],
    [0, BOOTS, 30, 25, 2, 'Tauri', 23, 'Tauri', 24, 1_765_000_000],
    [1, RING, 5, 4, 2, 'Tauri', 25, 'Tauri', 26, 1_766_000_000],
    [2, RELIC, 10, 10, 1, 'Tauri', 27, 'Tauri', 28, 1_765_000_000],
    [2, HISTORY, 40, 40, 1, 'Tauri', 29, 'Tauri', 30, 1_765_000_000]
  ]
};

const tooltipsFile: RaidItemTooltipsFile = {
  version: 1,
  items: [
    [RING, ['+1149 Stamina', '+1456 Critical Strike'], ''],
    [BOOTS, ['159 Armor'], ''],
    [HISTORY, [], 'Use: Grants 75 Artifact Power to your currently equipped Artifact.']
  ]
};

const emptyFile: RaidLootFile = { version: 1, bosses: [], difficulties: [], encounters: [], drops: [] };

class FakeDataFiles {
  constructor(private readonly loot: RaidLootFile | null, private readonly tooltips: RaidItemTooltipsFile | null) {}

  fetchJson<T>(path: string): Observable<T> {
    if (path === 'raid-log-data/index.json') {
      return of(raidIndex as T);
    }
    if (path === 'raid-log-data/item-tooltips.json' && this.tooltips) {
      return of(this.tooltips as T);
    }
    return path === 'assets/data/raid-loot.snapshot.json' && this.loot
      ? of(this.loot as T)
      : throwError(() => new Error(`No ${path}`));
  }

  refresh(): void {}
}

async function open(url: string, loot: RaidLootFile | null = lootFile, tooltips: RaidItemTooltipsFile | null = tooltipsFile) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'raid-logs/loot', component: RaidLogsLootPageComponent }]),
      provideLocationMocks(),
      { provide: DataFileService, useValue: new FakeDataFiles(loot, tooltips) }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, RaidLogsLootPageComponent);
  harness.detectChanges();
  return { harness, element: harness.routeNativeElement as HTMLElement, location: TestBed.inject(Location) };
}

function text(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function texts(element: Element, selector: string): string[] {
  return [...element.querySelectorAll(selector)].map(text);
}

async function hover(harness: RouterTestingHarness, target: Element): Promise<string[]> {
  await harness.fixture.whenStable();
  const event = new MouseEvent('pointerover', { bubbles: true });
  Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  target.dispatchEvent(event);
  const tip = (harness.routeNativeElement as HTMLElement).querySelector('.icon-tip.shown');
  return tip ? ['b', '.icon-tip-details', '.icon-tip-stats', '.icon-tip-secondary', '.icon-tip-description'].map(part => tip.querySelector(part)!.textContent) : [];
}

function named(element: Element, selector: string, name: string): Element {
  return [...element.querySelectorAll(selector)].find(entry => text(entry).includes(name))!;
}

function button(element: Element, selector: string, label: string): HTMLButtonElement {
  return [...element.querySelectorAll<HTMLButtonElement>(selector)].find(entry => text(entry).includes(label))!;
}

describe('RaidLogsLootPageComponent', () => {
  it('opens on every boss and difficulty, gear apart from the other drops', async () => {
    const { element } = await open('/raid-logs/loot');

    expect(text(element.querySelector('.controls .page-name'))).toBe('Loot from every boss on every difficulty');
    expect(texts(element, '.summary dd')).toEqual(['150', '650.4 per kill', '46.2', '40recipes, runes and books']);
    expect(texts(element, '.gear-table .item-name')).toEqual(['Tunnel Trudger Footguards', 'Grubby Silver Ring', 'Bioluminescent Mushroom']);
    expect(texts(element, '.other-table .item-name')).toEqual(['Brief History of the Aeons']);
    expect([...element.querySelectorAll('.boss-table tbody tr')].map(row => texts(row, 'td'))).toEqual([
      ['Nythendra', '110', '55', '0.5', 'Tunnel Trudger Footguards', 'Grubby Silver Ring'],
      ["Il'gynoth", '40', '10', '0.3', 'Bioluminescent Mushroom', 'Bioluminescent Mushroom']
    ]);
  });

  it('describes an item in a tooltip wherever it is named', async () => {
    const { harness, element } = await open('/raid-logs/loot?boss=nythendra');
    const ring = ['Grubby Silver Ring', 'Ring', '+1149 Stamina', '+1456 Critical Strike', ''];

    expect(await hover(harness, named(element, '.gear-table .item', 'Grubby Silver Ring'))).toEqual(ring);
    expect(await hover(harness, named(element, '.chance-grid .heat-name > span', 'Grubby Silver Ring'))).toEqual(ring);
    expect(await hover(harness, named(element, '.insight', 'Most dropped')))
      .toEqual(['Tunnel Trudger Footguards', 'Feet · Leather', '159 Armor', '', '']);
  });

  it('describes the other drops too, and shows the name alone when there are no tooltips', async () => {
    const withTooltips = await open('/raid-logs/loot');
    expect(await hover(withTooltips.harness, withTooltips.element.querySelector('.other-table .item')!))
      .toEqual(['Brief History of the Aeons', '', '', '', 'Use: Grants 75 Artifact Power to your currently equipped Artifact.']);

    TestBed.resetTestingModule();
    const without = await open('/raid-logs/loot', lootFile, null);
    expect(await hover(without.harness, named(without.element, '.gear-table .item', 'Grubby Silver Ring')))
      .toEqual(['Grubby Silver Ring', '', '', '', '']);
  });

  it('shows one boss on one difficulty from the URL, with each item\'s chance and odds', async () => {
    const { element } = await open('/raid-logs/loot?difficulty=mythic&boss=nythendra');

    expect(text(element.querySelector('.controls .page-name'))).toBe('Loot from Nythendra on Mythic');
    expect(texts(element, '.gear-table .item-name')).toEqual(['Grubby Silver Ring']);
    expect(text(element.querySelector('.gear-table .dropped'))).toBe('5');
    expect(text(element.querySelector('.gear-table .meter-share'))).toBe('40%');
    expect(text(element.querySelector('.gear-table .odds'))).toBe('1 in 2.5');
    expect(element.querySelector('.boss-table')).toBeNull();
  });

  it('sets a boss\'s items against each other on every difficulty, whichever one is picked', async () => {
    const { element } = await open('/raid-logs/loot?difficulty=mythic&boss=nythendra');

    expect(texts(element, '.chance-grid .heat-name-text')).toEqual(['Tunnel Trudger Footguards', 'Grubby Silver Ring']);
    expect(texts(element, '.chance-grid .heat-cell')).toEqual(['25%30×', '–', '20%20×', '40%5×']);
    expect(texts(element, '.chance-grid .difficulty-head.selected')).toEqual(['Mythic']);
  });

  it('writes the boss and difficulty to the URL without navigating, and Reset clears them', async () => {
    const { harness, element, location } = await open('/raid-logs/loot');

    button(element, '.boss-pick', 'Nythendra').click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/loot?boss=nythendra');

    button(element, '.difficulty-switch button', 'Heroic').click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/loot?difficulty=heroic&boss=nythendra');
    expect(text(element.querySelector('.controls .page-name'))).toBe('Loot from Nythendra on Heroic');

    element.querySelector<HTMLButtonElement>('.filter-reset')!.click();
    harness.detectChanges();
    expect(location.path()).toBe('/raid-logs/loot');
  });

  it('opens a boss from its row', async () => {
    const { harness, element, location } = await open('/raid-logs/loot?difficulty=heroic');

    button(element, '.boss-table button', "Il'gynoth").click();
    harness.detectChanges();

    expect(location.path()).toBe('/raid-logs/loot?difficulty=heroic&boss=ilgynoth');
    expect(texts(element, '.gear-table .item-name')).toEqual(['Bioluminescent Mushroom']);
  });

  it('rounds every drop chance to a whole percent', async () => {
    const drops: RaidLootDropEntry[] = [[0, RING, 9, 8, 2, 'Tauri', 1, 'Tauri', 1, 1]];
    const { element } = await open('/raid-logs/loot?boss=nythendra', { ...lootFile, encounters: [[0, 0, 99, 2_000, 2, 'Tauri', 1]], drops });

    expect(text(element.querySelector('.gear-table .meter-share'))).toBe('8%');
    expect(text(element.querySelector('.gear-table .odds'))).toBe('1 in 12');
    expect(text(element.querySelector('.chance-grid .heat-cell'))).toBe('8%9×');
  });

  it('puts each item\'s type under its name, with the boss while every boss shows', async () => {
    const overview = await open('/raid-logs/loot');
    expect(texts(overview.element, '.gear-table .item-sub')[0]).toBe('Feet · Leather · Nythendra');

    TestBed.resetTestingModule();
    const boss = await open('/raid-logs/loot?boss=nythendra');
    expect(texts(boss.element, '.gear-table .item-sub')[0]).toBe('Feet · Leather');
  });

  it('drops a boss the difficulty has no kills on', async () => {
    const { element } = await open('/raid-logs/loot?difficulty=mythic&boss=ilgynoth');

    expect(text(element.querySelector('.controls .page-name'))).toBe("Loot from Il'gynoth, The Heart of Corruption on every difficulty");
    expect(button(element, '.difficulty-switch button', 'Mythic').disabled).toBe(true);
  });

  it('keeps the gear table to one type, and ignores a type that doesn\'t exist', async () => {
    const { element } = await open('/raid-logs/loot?type=relic');
    expect(texts(element, '.gear-table .item-name')).toEqual(['Bioluminescent Mushroom']);
    expect(text(element.querySelector('#lootTypeTrigger .trigger-current'))).toBe('Relics');

    TestBed.resetTestingModule();
    const unknown = await open('/raid-logs/loot?type=sword');
    expect(texts(unknown.element, '.gear-table .item-name')).toHaveLength(3);
  });

  it('says so when a boss doesn\'t drop the picked type', async () => {
    const { element } = await open('/raid-logs/loot?boss=ilgynoth&type=ring');

    expect(text(element.querySelector('.gear .empty-note'))).toBe('No rings dropped here yet.');
  });

  it('links the latest drop and the records to their logs', async () => {
    const { element } = await open('/raid-logs/loot');

    expect(element.querySelector('.gear-table .last a')?.getAttribute('href')).toBe('/raid-logs/log/tauri/24');
    expect(texts(element, '.insight-title')).toEqual(['Tunnel Trudger Footguards', 'Grubby Silver Ring', 'Tunnel Trudger Footguards', '6 pieces of gear']);
    expect([...element.querySelectorAll('.insight a')].map(link => link.getAttribute('href'))).toEqual(['/raid-logs/log/tauri/23', '/raid-logs/log/tauri/20']);
  });

  it('shows the first 25 items until asked for all of them', async () => {
    const drops = Array.from({ length: 30 }, (_, i): RaidLootDropEntry =>
      [0, i < 4 ? 139320 + i : 139249 + i - 4, 50 - i, 10, 1, 'Tauri', 1, 'Tauri', 1, 1_765_000_000]).filter(([, id]) => id <= 139269 || id >= 139320);
    const { harness, element } = await open('/raid-logs/loot', { ...lootFile, encounters: [[0, 0, 100, 2_000, 6, 'Tauri', 20]], drops: [...drops, [0, RING, 9, 9, 1, 'Tauri', 1, 'Tauri', 1, 1], [0, BOOTS, 8, 8, 1, 'Tauri', 1, 'Tauri', 1, 1]] });
    expect(texts(element, '.gear-table .item-name')).toHaveLength(25);

    button(element, '.gear .show-more', 'Show all').click();
    harness.detectChanges();
    expect(texts(element, '.gear-table .item-name')).toHaveLength(27);
  });

  it('tells recipes with the same name apart by their rank', async () => {
    const rune = (id: number, dropped: number): RaidLootDropEntry => [0, id, dropped, dropped, 1, 'Tauri', 1, 'Tauri', 1, 1];
    const { element } = await open('/raid-logs/loot', { ...lootFile, drops: [rune(RUNE_RANK_1, 20), rune(RUNE_RANK_2, 10)] });

    expect(texts(element, '.other-table .item-name')).toEqual(['Vantus Rune Technique: Nythendra Rank 1', 'Vantus Rune Technique: Nythendra Rank 2']);
  });

  it('says so when no log has loot yet', async () => {
    const { element } = await open('/raid-logs/loot', emptyFile);

    expect(text(element.querySelector('.empty-note'))).toBe('No loot in the raid logs yet.');
  });

  it('offers a retry when the loot can\'t be loaded', async () => {
    const { element } = await open('/raid-logs/loot', null);

    expect(text(element)).toContain('The raid loot could not be loaded.');
  });
});
