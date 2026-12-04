import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { RareItemCharacter } from './rare-items';
import { RareMountsFile, isNotScannedYet, rareMountsView } from './rare-mounts';

const IVORY_RAPTOR = { id: 13317, name: 'Whistle of the Ivory Raptor' };
const PALOMINO = { id: 12354, name: 'Palomino Bridle' };
const BLACK_RAM = { id: 13328, name: 'Black Ram' };

function owner(name: string, realm: string, items: RareItemCharacter['items'], overrides: Partial<RareItemCharacter> = {}): RareItemCharacter {
  return { name, realm, race: 4, gender: 1, class: 11, guild: 'Outlaws', items, ...overrides };
}

function file(characters: RareItemCharacter[], overrides: Partial<RareMountsFile> = {}): RareMountsFile {
  return {
    version: 1,
    generatedAt: '2026-12-05T02:46:00+00:00',
    items: [IVORY_RAPTOR, PALOMINO, BLACK_RAM],
    characters,
    ...overrides
  };
}

describe('rareMountsView', () => {
  it('lists every mount in the list order, each with its owners by name and realm', () => {
    const view = rareMountsView(file([
      owner('Zuldaman', 'Tauri', [IVORY_RAPTOR]),
      owner('Larahh', 'Tauri', [PALOMINO, IVORY_RAPTOR]),
      owner('Agrael', 'Tauri', [IVORY_RAPTOR]),
      owner('Agrael', 'Evermoon', [IVORY_RAPTOR])
    ]));

    expect(view.groups.map(group => group.name)).toEqual(['Whistle of the Ivory Raptor', 'Palomino Bridle', 'Black Ram']);
    expect(view.groups[0].owners.map(row => `${row.character.name}-${row.character.realm}`)).toEqual([
      'Agrael-Evermoon',
      'Agrael-Tauri',
      'Larahh-Tauri',
      'Zuldaman-Tauri'
    ]);
    expect(view.groups[1].owners.map(row => row.character.name)).toEqual(['Larahh']);
  });

  it('counts each mount\'s owners and each character once over all mounts', () => {
    const view = rareMountsView(file([
      owner('Larahh', 'Tauri', [PALOMINO, IVORY_RAPTOR]),
      owner('Agrael', 'Tauri', [IVORY_RAPTOR])
    ]));

    expect(view.groups.map(group => [group.count, group.countLabel])).toEqual([
      [2, '2 characters'],
      [1, '1 character'],
      [0, '0 characters']
    ]);
    expect(view.ownerCount).toBe('2 characters');
  });

  it('gives each owner their race and class icons and their guild', () => {
    const [row] = rareMountsView(file([owner('Larahh', 'Tauri', [PALOMINO])])).groups[1].owners;

    expect(row.key).toBe('Tauri::Larahh');
    expect(row.className).toBe('Druid');
    expect(row.raceName).toBe('Night Elf');
    expect(row.classIcon).toContain('11');
    expect(row.character.guild).toBe('Outlaws');
  });

  it('ignores a mount the list no longer holds', () => {
    const retired = { id: 99999, name: 'Retired Mount' };

    const view = rareMountsView(file([owner('Larahh', 'Tauri', [retired, PALOMINO])]));

    expect(view.groups.map(group => group.id)).toEqual([13317, 12354, 13328]);
    expect(view.groups[1].count).toBe(1);
    expect(view.ownerCount).toBe('1 character');
  });

  it('names each mount\'s section by its item id', () => {
    expect(rareMountsView(file([])).groups.map(group => group.anchor)).toEqual(['mount-13317', 'mount-12354', 'mount-13328']);
  });

  it('keeps the scan time', () => {
    expect(rareMountsView(file([])).scannedAt.toISOString()).toBe('2026-12-05T02:46:00.000Z');
  });

  it('refuses a file of another version', () => {
    expect(() => rareMountsView(file([], { version: 2 }))).toThrow(/version 2/);
  });
});

describe('isNotScannedYet', () => {
  it('is true only when the file is not there yet', () => {
    expect(isNotScannedYet(new HttpErrorResponse({ status: 404 }))).toBe(true);
    expect(isNotScannedYet(new HttpErrorResponse({ status: 500 }))).toBe(false);
    expect(isNotScannedYet(new HttpErrorResponse({ status: 0 }))).toBe(false);
    expect(isNotScannedYet(new Error('Unsupported rare mounts version 2.'))).toBe(false);
  });
});
