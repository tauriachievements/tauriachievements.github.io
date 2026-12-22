import { SPEC_TOP_SCORES, summarizeSpecScores } from '../../shared/spec-charts/spec-performance';
import { RoleTierList, TIER_LIST_ROLES, roleTierList } from '../../shared/tier-list/tier-list';
import { TierListImageInfo } from '../../shared/tier-list/tier-list-image';
import { MythicPlusRun, rankPlayersBySpec } from './mythic-plus';

const keyFloor = (value: number) => ({ value, label: `+${value}`, title: `Keys +${value} and higher` });

export const KEY_LEVEL_FLOORS: ReadonlyArray<{ value: number; label: string; title: string }> = [
  { value: 0, label: 'All keys', title: 'Keys of every level' },
  ...[5, 10, 15, 20].map(keyFloor)
];

export function parseKeyLevel(value: string | null): number {
  return KEY_LEVEL_FLOORS.find(floor => floor.value > 0 && String(floor.value) === value)?.value ?? 0;
}

export function keyLevelScope(level: number): string {
  return level > 0 ? `on keys +${level} and higher` : 'this season';
}

export function mythicPlusTierLists(runs: readonly MythicPlusRun[], minLevel: number): RoleTierList[] {
  const scores = rankPlayersBySpec(minLevel > 0 ? runs.filter(run => run.keyLevel >= minLevel) : runs);
  return TIER_LIST_ROLES.map(({ role, title }) => roleTierList(
    summarizeSpecScores(definition => scores.get(definition) ?? [], player => player.key, role),
    {
      role,
      title,
      scoreName: 'Mythic+ score',
      rankingsQuery: spec => ({ view: 'players', class: spec.classId, spec: spec.spec })
    }));
}

export function mythicPlusImageInfo(season: { id: string; name: string }, minLevel: number): TierListImageInfo {
  return {
    kicker: 'TAURI LEGION · MYTHIC+',
    scope: season.name,
    tag: minLevel > 0 ? `Keys +${minLevel} and higher` : 'All keys',
    tagColor: '#f7b500',
    method: `Each spec's top ${SPEC_TOP_SCORES} Mythic+ scores, averaged, each character scored on their runs as that spec.`,
    fileStem: `mythic-plus-${season.id}-${minLevel > 0 ? `plus-${minLevel}` : 'all-keys'}`
  };
}
