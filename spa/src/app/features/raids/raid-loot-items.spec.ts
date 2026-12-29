import { describe, expect, it } from 'vitest';
import { LOOT_KINDS, itemRank, lootType, parseLootKind } from './raid-loot-items';

describe('lootType', () => {
  it('names an armor piece by its slot and armor type', () => {
    expect(lootType(139200)).toEqual({ kind: 'leather', label: 'Feet · Leather' });
    expect(lootType(138216)).toEqual({ kind: 'plate', label: 'Chest · Plate' });
  });

  it('names everything else you equip by its slot alone', () => {
    expect(lootType(139236)).toEqual({ kind: 'ring', label: 'Ring' });
    expect(lootType(139332)).toEqual({ kind: 'neck', label: 'Necklace' });
    expect(lootType(138221)).toEqual({ kind: 'back', label: 'Cloak' });
    expect(lootType(139320)).toEqual({ kind: 'trinket', label: 'Trinket' });
    expect(lootType(139249)).toEqual({ kind: 'relic', label: 'Relic' });
  });

  it('gives a recipe, an illusion or an unknown item no type', () => {
    expect(lootType(127934)).toBeUndefined();
    expect(lootType(138827)).toBeUndefined();
    expect(lootType(1)).toBeUndefined();
  });
});

describe('parseLootKind', () => {
  it('reads a kind back from the URL and drops anything else', () => {
    expect(parseLootKind('relic')).toBe('relic');
    expect(parseLootKind('Relic')).toBeUndefined();
    expect(parseLootKind(null)).toBeUndefined();
  });

  it('has one filter label per kind', () => {
    expect(new Set(LOOT_KINDS.map(entry => entry.kind)).size).toBe(LOOT_KINDS.length);
  });
});

describe('itemRank', () => {
  it('tells the two Vantus rune recipes of a boss apart, and leaves the rest without a rank', () => {
    expect([139635, 139641].map(itemRank)).toEqual([1, 1]);
    expect([137747, 137753].map(itemRank)).toEqual([2, 2]);
    expect([139236, 138781].map(itemRank)).toEqual([undefined, undefined]);
  });
});
