import { describe, expect, it } from 'vitest';
import { isGiveawayRunning } from './giveaway';

describe('isGiveawayRunning', () => {
  it('runs until 26 December 2026, 19:00 in Budapest', () => {
    expect(isGiveawayRunning(new Date('2026-12-12T12:00:00+01:00'))).toBe(true);
    expect(isGiveawayRunning(new Date('2026-12-26T18:59:59+01:00'))).toBe(true);
  });

  it('ends at 19:00 Budapest time, which is 18:00 UTC', () => {
    expect(isGiveawayRunning(new Date('2026-12-26T19:00:00+01:00'))).toBe(false);
    expect(isGiveawayRunning(new Date('2026-12-26T17:59:59Z'))).toBe(true);
    expect(isGiveawayRunning(new Date('2026-12-26T18:00:00Z'))).toBe(false);
  });

  it('stays over after that', () => {
    expect(isGiveawayRunning(new Date('2026-12-27T12:00:00+01:00'))).toBe(false);
    expect(isGiveawayRunning(new Date('2027-06-01T12:00:00+02:00'))).toBe(false);
  });
});
