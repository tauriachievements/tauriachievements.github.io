import { LadderSelectOption } from '../../players/player-filter-options';
import { LadderSort } from './ladder.types';

export const DEFAULT_SORT: LadderSort = 'achievementPoints';
export const DEFAULT_PAGE_SIZE = 100;
export const PAGE_SIZE_OPTIONS = [100, 500, 1000] as const;

export const SORT_OPTIONS: ReadonlyArray<LadderSelectOption<LadderSort>> = [
  { value: 'achievementPoints', label: 'Character achievements' },
  { value: 'achievementsTotal', label: 'Account-wide achievements' },
  { value: 'honorableKills', label: 'Honorable kills' },
  { value: 'playedTime', label: 'Time played' },
  { value: 'ilvl', label: 'Item level' },
  { value: 'appearanceCount', label: 'Appearances' },
  { value: 'mountCount', label: 'Mounts' }
];
