import { describe, it, expect } from 'vitest';
import { samePlaceBy, sharedPlaces } from './places';

describe('sharedPlaces', () => {
  const byValue = samePlaceBy((entry: { value: number }) => entry.value);

  it('numbers an ordered list from 1, and the same value shares a place and skips the places it takes', () => {
    const ordered = [{ value: 30 }, { value: 20 }, { value: 20 }, { value: 20 }, { value: 10 }, { value: 10 }, { value: 5 }];

    expect(sharedPlaces(ordered, byValue)).toEqual([1, 2, 2, 2, 5, 5, 7]);
  });

  it('shares a place only between neighbours, so a value seen earlier in the list starts its own place', () => {
    expect(sharedPlaces([{ value: 1 }, { value: 2 }, { value: 1 }], byValue)).toEqual([1, 2, 3]);
  });

  it('gives an empty list no places', () => {
    expect(sharedPlaces([], byValue)).toEqual([]);
  });

  it('takes any rule for what counts as the same place', () => {
    const ordered = [
      { group: 'active', rating: 1500 },
      { group: 'active', rating: 1500 },
      { group: 'rest', rating: 1500 }
    ];

    expect(sharedPlaces(ordered, (a, b) => a.group === b.group && a.rating === b.rating)).toEqual([1, 1, 3]);
  });
});
