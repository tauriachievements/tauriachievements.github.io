import { describe, expect, it } from 'vitest';
import { buildHistoryComparisonLabel } from './ladder-history.mapper';

describe('buildHistoryComparisonLabel', () => {
  it('names the day of the snapshot before the latest one', () => {
    expect(buildHistoryComparisonLabel([new Date(2026, 8, 15), new Date(2026, 8, 16), new Date(2026, 8, 17)])).toBe('16 Sep');
  });

  it('is empty until there are two snapshots', () => {
    expect(buildHistoryComparisonLabel([new Date(2026, 8, 17)])).toBe('');
  });
});
