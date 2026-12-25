export interface ScanChange {
  readonly rank: number;
  readonly value: number;
  readonly isNew: boolean;
}

import { SamePlace, samePlaceBy, sharedPlaces } from './places';

export const SINCE_LAST_SCAN = 'since the last scan';

export function scanChanges<T>(
  current: readonly T[],
  previous: readonly T[],
  key: (entry: T) => string,
  value: (entry: T) => number,
  same: SamePlace<T> = samePlaceBy(value)
): Map<string, ScanChange> {
  const previousPlaces = sharedPlaces(previous, same);
  const before = new Map(previous.map((entry, index) => [key(entry), { rank: previousPlaces[index], value: value(entry) }]));
  const places = sharedPlaces(current, same);
  const changes = new Map<string, ScanChange>();

  current.forEach((entry, index) => {
    const entryKey = key(entry);
    const earlier = before.get(entryKey);
    const rank = places[index];
    const now = value(entry);
    if (!earlier) {
      changes.set(entryKey, { rank: 0, value: 0, isNew: true });
    } else if (earlier.rank !== rank || earlier.value !== now) {
      changes.set(entryKey, { rank: earlier.rank - rank, value: now - earlier.value, isNew: false });
    }
  });

  return changes;
}

const withSeparators = (magnitude: number) => magnitude.toLocaleString('en-US');

export function signedChange(change: number, format: (magnitude: number) => string = withSeparators): string {
  return `${change > 0 ? '+' : '−'}${format(Math.abs(change))}`;
}

export function rankChangeLabel(change: number, since = SINCE_LAST_SCAN): string {
  const ranks = Math.abs(change) === 1 ? 'rank' : 'ranks';
  return `${change > 0 ? 'Climbed' : 'Fell'} ${withSeparators(Math.abs(change))} ${ranks} ${since}`;
}

export function valueChangeLabel(
  change: number,
  unit: string,
  since = SINCE_LAST_SCAN,
  format?: (magnitude: number) => string
): string {
  return `${signedChange(change, format)} ${unit} ${since}`;
}
