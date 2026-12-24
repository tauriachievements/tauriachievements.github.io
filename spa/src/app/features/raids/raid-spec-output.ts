import { getClassColor } from '../../game/class-colors';
import { getSpecArtPath } from '../../game/classIconHelper';
import { CLASS_NAMES, Role } from '../../game/wow';
import { specsForRole } from '../../game/wow-specs';
import { samePlaceBy, sharedPlaces } from '../../shared/places';
import { topAverage } from '../../shared/spec-charts/spec-performance';
import { FEW_PLAYERS, RankingsQuery, percentOfBest } from '../../shared/tier-list/tier-list';
import { characterKey } from './raid-logs';
import { RaidBoss, RaidKillDetails } from './raid-logs.types';
import { countsForScore, specMetric } from './raid-scores';

export interface SpecOutput {
  id: number;
  rank: number;
  name: string;
  color: string;
  lightText: boolean;
  art: string;
  value: number;
  percent: number;
  barPercent: number;
  count: number;
  fewPlayers: boolean;
  note: string;
  label: string;
  rankingsQuery: RankingsQuery;
}

export interface SpecOutputChart {
  role: Role;
  title: string;
  unit: string;
  rows: SpecOutput[];
}

const CHARTS: ReadonlyArray<Omit<SpecOutputChart, 'rows'>> = [
  { role: 'dps', title: 'DPS', unit: 'DPS' },
  { role: 'healer', title: 'Healing', unit: 'HPS' },
  { role: 'tank', title: 'Tank DPS', unit: 'DPS' }
];

const LIGHT_TEXT_CLASSES: ReadonlySet<number> = new Set([6, 7, 12]);

type BestByCharacter = Map<string, number>;
type BestsByBoss = Map<string, BestByCharacter>;

function bestsBySpec(bosses: readonly RaidBoss[], kills: readonly RaidKillDetails[]): Map<number, BestsByBoss> {
  const scoredBosses = new Set(bosses.filter(countsForScore).map(boss => boss.slug));
  const specs = new Map<number, BestsByBoss>();
  for (const kill of kills) {
    if (!scoredBosses.has(kill.boss.slug)) {
      continue;
    }

    for (const member of kill.members) {
      const { character, spec } = member;
      if (!spec || character.former) {
        continue;
      }

      const specBosses: BestsByBoss = specs.get(spec.id) ?? new Map();
      specs.set(spec.id, specBosses);
      const bests: BestByCharacter = specBosses.get(kill.boss.slug) ?? new Map();
      specBosses.set(kill.boss.slug, bests);
      const key = characterKey(character);
      bests.set(key, Math.max(bests.get(key) ?? 0, member[specMetric(spec)]));
    }
  }
  return specs;
}

function mean(values: readonly number[]): number {
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function chartRows(bySpec: ReadonlyMap<number, BestsByBoss>, role: Role, unit: string, difficulty: string): SpecOutput[] {
  const specs = specsForRole(role).flatMap(definition => {
    const specBosses = bySpec.get(definition.id);
    return specBosses ? [{
      definition,
      specBosses,
      value: mean([...specBosses.values()].map(bests => topAverage([...bests.values()])))
    }] : [];
  }).sort((a, b) => b.value - a.value);

  const places = sharedPlaces(specs, samePlaceBy(spec => spec.value));
  const best = specs[0]?.value ?? 0;
  const killedBosses = new Set(specs.flatMap(({ specBosses }) => [...specBosses.keys()])).size;

  return specs.map(({ definition, specBosses, value }, index): SpecOutput => {
    const count = new Set([...specBosses.values()].flatMap(bests => [...bests.keys()])).size;
    const percent = percentOfBest(value, best);
    const fewPlayers = count < FEW_PLAYERS;
    const className = CLASS_NAMES[definition.classId];
    const name = `${definition.spec} ${className}`;
    const facts = [
      `${value.toLocaleString('en-US')} ${unit}`,
      `${percent}% of the best`,
      `${fewPlayers ? 'only ' : ''}${count.toLocaleString('en-US')} ${count === 1 ? 'character' : 'characters'}`,
      ...(specBosses.size < killedBosses ? [`${specBosses.size} of ${killedBosses} bosses`] : [])
    ];
    return {
      id: definition.id,
      rank: places[index],
      name,
      color: getClassColor(definition.classId) ?? '#9a9a9a',
      lightText: LIGHT_TEXT_CLASSES.has(definition.classId),
      art: getSpecArtPath(className, definition.spec),
      value,
      percent,
      barPercent: best > 0 ? value / best * 100 : 0,
      count,
      fewPlayers,
      note: facts.join(' · '),
      label: `${name}: ${facts.join(', ')}. Open its rankings.`,
      rankingsQuery: { difficulty, role: role === 'dps' ? null : role, class: definition.classId, spec: definition.id }
    };
  });
}

export function specOutputCharts(bosses: readonly RaidBoss[], kills: readonly RaidKillDetails[], difficulty: string): SpecOutputChart[] {
  const bySpec = bestsBySpec(bosses, kills);
  return CHARTS.map(chart => ({ ...chart, rows: chartRows(bySpec, chart.role, chart.unit, difficulty) }));
}
