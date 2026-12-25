import { describe, expect, it } from 'vitest';
import { getRaceIconPath } from './raceIconHelper';

describe('getRaceIconPath', () => {
  it('builds the path from the race and gender', () => {
    expect(getRaceIconPath(10, 1)).toBe('assets/race-icons/10-1.webp');
    expect(getRaceIconPath('26', '0')).toBe('assets/race-icons/26-0.webp');
  });

  it('shows a neutral Pandaren with the Pandaren portrait', () => {
    expect(getRaceIconPath(24, 0)).toBe('assets/race-icons/25-0.webp');
    expect(getRaceIconPath('24', '1')).toBe('assets/race-icons/25-1.webp');
  });
});
