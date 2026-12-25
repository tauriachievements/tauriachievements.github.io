import { dateLabel } from '../../shared/date-format';

export function splitLadderHistoryPlayerKey(playerKey: string): { realm: string; name: string } {
  const separatorIndex = playerKey.indexOf('::');
  if (separatorIndex === -1) {
    return { realm: '', name: playerKey };
  }

  return {
    realm: playerKey.slice(0, separatorIndex),
    name: playerKey.slice(separatorIndex + 2)
  };
}

export function buildHistoryComparisonLabel(snapshots: readonly Date[]): string {
  if (snapshots.length < 2) {
    return '';
  }

  return dateLabel(snapshots[snapshots.length - 2], 'day');
}
