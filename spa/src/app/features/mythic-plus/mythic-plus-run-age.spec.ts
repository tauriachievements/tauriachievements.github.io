import { describe, expect, it } from 'vitest';
import { runAge } from './mythic-plus-run-age';

describe('runAge', () => {
  const now = Date.parse('2026-12-31T12:00:00Z');

  it('counts minutes, then hours, then whole days', () => {
    expect([
      '2026-12-31T11:59:30Z', '2026-12-31T11:58:00Z', '2026-12-31T11:01:00Z',
      '2026-12-31T10:30:00Z', '2026-12-30T12:01:00Z', '2026-12-30T12:00:00Z', '2026-11-23T10:00:00Z'
    ].map(completedAt => runAge(completedAt, now)))
      .toEqual(['just now', '2 min ago', '59 min ago', '1 h ago', '23 h ago', '1 d ago', '38 d ago']);
  });

  it('reads a run finished ahead of the visitor clock as just now', () => {
    expect(runAge('2026-12-31T12:05:00Z', now)).toBe('just now');
  });
});
