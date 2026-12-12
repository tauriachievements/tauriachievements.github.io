import { describe, expect, it } from 'vitest';
import { isChristmasSeason, snowflakes } from './christmas';

describe('isChristmasSeason', () => {
  it('starts at midnight on the first of December, by the reader\'s own clock', () => {
    expect(isChristmasSeason(new Date(2026, 10, 30, 23, 59, 59))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 11, 1, 0, 0, 0))).toBe(true);
  });

  it('lasts through Christmas and New Year', () => {
    expect(isChristmasSeason(new Date(2026, 11, 24, 18, 0))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 31, 23, 59))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 1, 0, 0))).toBe(true);
  });

  it('ends after the sixth of January', () => {
    expect(isChristmasSeason(new Date(2027, 0, 6, 23, 59, 59))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 7, 0, 0, 0))).toBe(false);
  });

  it('stays off the rest of the year', () => {
    expect(isChristmasSeason(new Date(2026, 9, 22, 12, 0))).toBe(false);
    expect(isChristmasSeason(new Date(2027, 6, 1, 12, 0))).toBe(false);
  });
});

describe('snowflakes', () => {
  it('makes the number of flakes asked for', () => {
    expect(snowflakes(40)).toHaveLength(40);
    expect(snowflakes(0)).toEqual([]);
  });

  it('places the same flakes on every visit', () => {
    expect(snowflakes(12)).toEqual(snowflakes(12));
  });

  it('keeps every flake small, slow and faint', () => {
    for (const flake of snowflakes(200)) {
      expect(flake.left).toBeGreaterThanOrEqual(0);
      expect(flake.left).toBeLessThan(100);
      expect(flake.size).toBeGreaterThanOrEqual(2);
      expect(flake.size).toBeLessThanOrEqual(5);
      expect(flake.fall).toBeGreaterThanOrEqual(10);
      expect(flake.fall).toBeLessThanOrEqual(22);
      expect(flake.sway).toBeGreaterThanOrEqual(3);
      expect(flake.sway).toBeLessThanOrEqual(6);
      expect(Math.abs(flake.drift)).toBeLessThanOrEqual(30);
      expect(flake.opacity).toBeGreaterThanOrEqual(0.3);
      expect(flake.opacity).toBeLessThanOrEqual(0.8);
    }
  });

  it('starts every flake part-way down, so the first screen already has snow on it', () => {
    for (const flake of snowflakes(200)) {
      expect(flake.delay).toBeLessThanOrEqual(0);
      expect(flake.delay).toBeGreaterThan(-flake.fall);
    }
  });

  it('spreads the flakes across the whole width', () => {
    const quarters = new Set(snowflakes(40).map(flake => Math.floor(flake.left / 25)));

    expect(quarters).toEqual(new Set([0, 1, 2, 3]));
  });

  it('spreads the first flakes across the width too, since phones show only those', () => {
    const halves = new Set(snowflakes(40).slice(0, 8).map(flake => Math.floor(flake.left / 50)));

    expect(halves).toEqual(new Set([0, 1]));
  });
});
