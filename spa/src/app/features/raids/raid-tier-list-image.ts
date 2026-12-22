import { SPEC_TOP_SCORES } from '../../shared/spec-charts/spec-performance';
import { TierListImageInfo } from '../../shared/tier-list/tier-list-image';
import { DIFFICULTY_COLORS } from './raid-display';

export function raidImageInfo(raid: { name: string; slug: string }, difficulty: { slug: string; name: string }): TierListImageInfo {
  return {
    kicker: 'TAURI LEGION · RAID LOGS',
    scope: raid.name,
    tag: difficulty.name,
    tagColor: DIFFICULTY_COLORS[difficulty.slug] ?? '#e0e0e0',
    method: `Each spec's top ${SPEC_TOP_SCORES} scores, averaged: HPS for healers, DPS for everyone else.`,
    fileStem: `${raid.slug}-${difficulty.slug}`
  };
}
