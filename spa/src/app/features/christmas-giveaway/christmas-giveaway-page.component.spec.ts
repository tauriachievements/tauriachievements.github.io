import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DataFileService } from '../../core/data-file.service';
import { CHRISTMAS_GIVEAWAY_FILE, ChristmasGiveawayFile, GiveawayCharacter } from './christmas-giveaway';
import { ChristmasGiveawayPageComponent } from './christmas-giveaway-page.component';

const FILE: ChristmasGiveawayFile = {
  version: 1,
  generatedAt: '2026-12-16T21:00:00Z',
  raid: { name: 'The Emerald Nightmare', difficulty: 'Mythic' },
  characters: [
    {
      name: 'Xyhop', realm: 'Evermoon', classId: 5, guild: 'Competence Optional',
      achievementPoints: 20680, honorableKills: 77912, mythicPlusScore: 1283.5, raidScore: 4223, raidRole: 'dps', rating2v2: 1177
    },
    {
      name: 'Larahh', realm: 'Tauri', classId: 11, guild: 'Outlaws',
      achievementPoints: 21035, honorableKills: 337930, mythicPlusScore: 1700.5, raidScore: 4121, raidRole: 'healer', rating2v2: 1999
    },
    { name: 'Nap', realm: 'Evermoon', classId: 11, guild: 'Idiocracy', achievementPoints: 2450, honorableKills: 125, mythicPlusScore: 1470 },
    { name: 'Ghost', realm: 'Evermoon', notFound: true }
  ]
};

class FakeDataFiles {
  constructor(private readonly file: ChristmasGiveawayFile | null = FILE) {}

  getJson<T>(path: string): Observable<T> {
    if (!this.file || path !== CHRISTMAS_GIVEAWAY_FILE) {
      return throwError(() => new Error('offline'));
    }
    return of(this.file as T);
  }
}

async function open(dataFiles = new FakeDataFiles()) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'christmas-giveaway', component: ChristmasGiveawayPageComponent }]),
      { provide: DataFileService, useValue: dataFiles }
    ]
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/christmas-giveaway', ChristmasGiveawayPageComponent);
  harness.detectChanges();
  return { harness, element: harness.routeNativeElement as HTMLElement };
}

const texts = (element: HTMLElement, selector: string) =>
  Array.from(element.querySelectorAll(selector)).map(node => node.textContent!.replace(/\s+/g, ' ').trim());

function sortButton(element: HTMLElement, label: string): HTMLButtonElement {
  return Array.from(element.querySelectorAll<HTMLButtonElement>('th button'))
    .find(button => button.getAttribute('aria-label')?.startsWith(`Sort by ${label}`))!;
}

describe('ChristmasGiveawayPageComponent', () => {
  it('lists the characters by achievement points, with the five stats', async () => {
    const { element } = await open();

    expect(texts(element, 'thead th')).toEqual(['Pick', 'Character', 'Ach', 'HK', 'M+', 'Raid', '2v2']);
    expect(texts(element, 'tbody .character-name')).toEqual(['Larahh', 'Xyhop', 'Nap', 'Ghost']);
    expect(texts(element, 'tbody .character-cell')).toEqual(['Larahh', 'Xyhop', 'Nap', 'Ghost']);
    expect(texts(element, 'tbody tr:first-child td.number')).toEqual(['21,035', '337,930', '1,700.5', '4,121', '1,999']);
    expect(element.querySelector('th[aria-sort="descending"]')?.textContent).toContain('Ach');
  });

  it('sorts by the column picked, high to low first, then low to high', async () => {
    const { harness, element } = await open();

    sortButton(element, 'M+').click();
    harness.detectChanges();
    expect(texts(element, 'tbody .character-name')).toEqual(['Larahh', 'Nap', 'Xyhop', 'Ghost']);

    sortButton(element, 'M+').click();
    harness.detectChanges();
    expect(texts(element, 'tbody .character-name')).toEqual(['Xyhop', 'Nap', 'Larahh', 'Ghost']);
    expect(element.querySelector('th[aria-sort="ascending"]')?.textContent).toContain('M+');
  });

  it('shows a dash for a missing score or rating, and the role a raid score is in', async () => {
    const { element } = await open();
    const nap = Array.from(element.querySelectorAll<HTMLElement>('tbody tr')).find(row => row.textContent?.includes('Nap'))!;

    expect(texts(nap, 'td.number').slice(3)).toEqual(['–', '–']);
    expect(element.querySelector('tbody tr:first-child .raid-role')?.getAttribute('title')).toBe('Healer');
  });

  it('names a character the armory does not know', async () => {
    const { element } = await open();

    const ghost = element.querySelector<HTMLElement>('tbody tr:last-child')!;

    expect(texts(ghost, '.character-name, .missing-note')).toEqual(['Ghost', 'Not found on the armory']);
    expect(ghost.querySelectorAll('td.number')).toHaveLength(0);
  });

  it('links each name to the armory in its class colour', async () => {
    const { element } = await open();
    const link = element.querySelector<HTMLAnchorElement>('tbody tr:first-child a.character-name')!;

    expect(link.getAttribute('href')).toContain('n=Larahh');
    expect(link.style.color).not.toBe('');
  });

  it('says so when nobody is on the list yet', async () => {
    const { element } = await open(new FakeDataFiles({ version: 1, characters: [] }));

    expect(element.textContent).toContain('Nobody is on the list yet.');
    expect(element.querySelector('table')).toBeNull();
  });

  it('says so when the giveaway cannot be loaded', async () => {
    const { element } = await open(new FakeDataFiles(null));

    expect(element.textContent).toContain('The giveaway could not be loaded.');
  });
});

describe('ChristmasGiveawayPageComponent ranking', () => {
  const dialogMethods = ['showModal', 'close'] as const;
  const nativeDialogMethods = dialogMethods.map(name => Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name));

  const extra = (name: string): GiveawayCharacter => ({ name, realm: 'Tauri', achievementPoints: 10, honorableKills: 10 });
  const crowd = new FakeDataFiles({ ...FILE, characters: [...FILE.characters, extra('Aaa'), extra('Bbb'), extra('Ccc')] });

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

  const box = (element: HTMLElement, name: string) =>
    element.querySelector<HTMLInputElement>(`input[aria-label="Pick ${name}"]`)!;
  const button = (element: HTMLElement, selector: string) => element.querySelector<HTMLButtonElement>(selector)!;

  async function pick(page: Awaited<ReturnType<typeof open>>, ...names: string[]) {
    for (const name of names) {
      box(page.element, name).click();
      await page.harness.fixture.whenStable();
    }
  }

  it('ranks once two characters are picked', async () => {
    const page = await open();
    expect(button(page.element, '.rank-button').disabled).toBe(true);

    await pick(page, 'Xyhop');
    expect(button(page.element, '.rank-button').disabled).toBe(true);

    await pick(page, 'Nap');
    expect(button(page.element, '.rank-button').disabled).toBe(false);
    expect(texts(page.element, '.pick-count')).toEqual(['2 of 5 picked']);
  });

  it('stops at five picks until one is taken back', async () => {
    const page = await open(crowd);
    await pick(page, 'Xyhop', 'Larahh', 'Nap', 'Aaa', 'Bbb');

    expect(box(page.element, 'Ccc').disabled).toBe(true);
    expect(box(page.element, 'Aaa').disabled).toBe(false);

    await pick(page, 'Aaa');
    expect(box(page.element, 'Ccc').disabled).toBe(false);
  });

  it('cannot pick a character the armory does not know', async () => {
    const { element } = await open();

    expect(box(element, 'Ghost').disabled).toBe(true);
  });

  it('clears the picks', async () => {
    const page = await open();
    await pick(page, 'Xyhop', 'Nap');

    button(page.element, '.clear-button').click();
    await page.harness.fixture.whenStable();

    expect(page.element.querySelectorAll('input:checked')).toHaveLength(0);
    expect(button(page.element, '.rank-button').disabled).toBe(true);
  });

  it('shows the winner, the stats and the points in a popup, and keeps the picks when it closes', async () => {
    const page = await open();
    await pick(page, 'Xyhop', 'Nap', 'Larahh');

    button(page.element, '.rank-button').click();
    await page.harness.fixture.whenStable();

    const dialog = page.element.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(texts(dialog, '.winner')).toEqual(['Larahh wins with 14 points']);
    expect(texts(dialog, '.stats tbody tr:first-child > *')).toEqual(['Larahh', '21,035', '337,930', '1,700.5', '4,121', '1,999']);
    expect(texts(dialog, '.points thead th')).toEqual(['Character', 'Ach', 'HK', 'M+', 'Raid', '2v2', 'Total']);
    expect(texts(dialog, '.points tbody tr:first-child > *')).toEqual(['Larahh', '3', '3', '3', '2', '3', '14']);

    button(dialog, '.close-button').click();
    await page.harness.fixture.whenStable();
    expect(page.element.querySelector('dialog')).toBeNull();
    expect(page.element.querySelectorAll('input:checked')).toHaveLength(3);
  });

  it('names everyone who shares first place', async () => {
    const page = await open(crowd);
    await pick(page, 'Aaa', 'Bbb');

    button(page.element, '.rank-button').click();
    await page.harness.fixture.whenStable();

    expect(texts(page.element, 'dialog .winner')).toEqual(['Aaa and Bbb tie with 10 points']);
  });
});
