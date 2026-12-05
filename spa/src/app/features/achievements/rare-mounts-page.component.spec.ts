import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataFileService } from '../../core/data-file.service';
import { RareItemCharacter } from './rare-items';
import { RareMountsFile } from './rare-mounts';
import { RareMountsPageComponent } from './rare-mounts-page.component';

const IVORY_RAPTOR = { id: 13317, name: 'Whistle of the Ivory Raptor' };
const PALOMINO = { id: 12354, name: 'Palomino Bridle' };
const FROSTSABER = { id: 12302, name: 'Reins of the Ancient Frostsaber' };

function owner(name: string, items: RareItemCharacter['items']): RareItemCharacter {
  return { name, realm: 'Tauri', race: 4, gender: 1, class: 11, guild: 'Outlaws', items };
}

const SABER_OWNERS = Array.from({ length: 120 }, (_, index) => owner(`Saber${String(index + 1).padStart(3, '0')}`, [FROSTSABER]));

const FILE: RareMountsFile = {
  version: 1,
  generatedAt: '2026-12-05T02:46:00+00:00',
  items: [IVORY_RAPTOR, PALOMINO, FROSTSABER],
  characters: [owner('Agrael', [IVORY_RAPTOR]), owner('Larahh', [IVORY_RAPTOR, PALOMINO]), ...SABER_OWNERS]
};

const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim();

function open() {
  TestBed.configureTestingModule({
    providers: [{ provide: DataFileService, useValue: { getJson: () => of(FILE) } }]
  });
  const fixture = TestBed.createComponent(RareMountsPageComponent);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;

  const mountRows = () => [...element.querySelectorAll<HTMLTableRowElement>('.mount-row')];
  const mountRow = (name: string) => mountRows().find(row => text(row)?.includes(name))!;
  const click = (target: Element | null | undefined) => {
    (target as HTMLElement).click();
    fixture.detectChanges();
  };

  return {
    element,
    mountRows,
    mountRow,
    toggle: (name: string) => click(mountRow(name).querySelector('button')),
    click,
    ownerRows: () => [...element.querySelectorAll('.owners-row')],
    ownerNames: () => [...element.querySelectorAll('.owners-row .character a')].map(link => text(link)),
    expanded: (name: string) => mountRow(name).querySelector('button')?.getAttribute('aria-expanded')
  };
}

describe('RareMountsPageComponent', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });

  it('lists only the mounts and their owner counts until a mount is opened', () => {
    const page = open();

    expect(page.mountRows().map(row => [...row.cells].map(cell => text(cell)))).toEqual([
      ['Whistle of the Ivory Raptor', '2'],
      ['Palomino Bridle', '1'],
      ['Reins of the Ancient Frostsaber', '120']
    ]);
    expect(page.ownerRows()).toHaveLength(0);
    expect(page.element.querySelector('.character')).toBeNull();
    expect(page.expanded('Palomino Bridle')).toBe('false');
  });

  it('opens a mount\'s owners right under its row', () => {
    const page = open();

    page.toggle('Whistle of the Ivory Raptor');

    expect(page.ownerNames()).toEqual(['Agrael', 'Larahh']);
    expect(page.mountRow('Whistle of the Ivory Raptor').nextElementSibling).toBe(page.ownerRows()[0]);
    expect(page.expanded('Whistle of the Ivory Raptor')).toBe('true');
  });

  it('closes the open mount when another one opens', () => {
    const page = open();

    page.toggle('Whistle of the Ivory Raptor');
    page.toggle('Palomino Bridle');

    expect(page.ownerRows()).toHaveLength(1);
    expect(page.ownerNames()).toEqual(['Larahh']);
    expect(page.mountRow('Palomino Bridle').nextElementSibling).toBe(page.ownerRows()[0]);
    expect(page.expanded('Whistle of the Ivory Raptor')).toBe('false');
    expect(page.expanded('Palomino Bridle')).toBe('true');
  });

  it('closes a mount that is clicked again', () => {
    const page = open();

    page.toggle('Palomino Bridle');
    page.toggle('Palomino Bridle');

    expect(page.ownerRows()).toHaveLength(0);
    expect(page.expanded('Palomino Bridle')).toBe('false');
  });

  it('opens a mount from anywhere on its row', () => {
    const page = open();

    page.click(page.mountRow('Palomino Bridle').cells[1]);

    expect(page.ownerNames()).toEqual(['Larahh']);
  });

  it('shows an open mount\'s owners 50 a page, from the first page each time it opens', () => {
    const page = open();
    const pagerButton = (label: string) => [...page.element.querySelectorAll('.owners-row app-pager button')]
      .find(button => text(button)?.includes(label));

    page.toggle('Reins of the Ancient Frostsaber');

    expect(page.ownerNames()).toHaveLength(50);
    expect(page.ownerNames()[0]).toBe('Saber001');
    expect(text(page.element.querySelector('.owners-row .pager-status'))).toBe('Page 1 of 3 · 120 characters');

    page.click(pagerButton('Last'));

    expect(page.ownerNames()).toHaveLength(20);
    expect(page.ownerNames()[0]).toBe('Saber101');

    page.toggle('Whistle of the Ivory Raptor');

    expect(page.element.querySelector('.owners-row app-pager')).toBeNull();

    page.toggle('Reins of the Ancient Frostsaber');

    expect(page.ownerNames()[0]).toBe('Saber001');
    expect(text(page.element.querySelector('.owners-row .pager-status'))).toBe('Page 1 of 3 · 120 characters');
  });
});
