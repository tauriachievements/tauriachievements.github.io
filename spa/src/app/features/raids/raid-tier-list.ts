import { ROLE_FILTER_LABELS, Role } from '../../game/wow';
import { RoleTierList, roleTierList, tierListOrder } from '../../shared/tier-list/tier-list';
import { RaidSpec } from './raid-logs.types';
import { SpecCharacterScore, specPerformance } from './raid-scores';

type SpecScores = ReadonlyMap<RaidSpec, readonly SpecCharacterScore[]>;

export function raidTierListOrder(scores: SpecScores, role: Role): number[] {
  return tierListOrder(specPerformance(scores, role));
}

export function raidTierList(scores: SpecScores, role: Role, title: string, difficulty: string): RoleTierList {
  return roleTierList(specPerformance(scores, role), {
    role,
    title,
    scoreName: `${ROLE_FILTER_LABELS[role]} score`,
    rankingsQuery: spec => ({ difficulty, role: role === 'dps' ? null : role, class: spec.classId, spec: spec.id })
  });
}
