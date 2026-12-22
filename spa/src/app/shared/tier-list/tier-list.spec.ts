import { describe, expect, it } from 'vitest';
import { LEGION_SPECS } from '../../game/wow-specs';
import { RoleFilter } from '../../game/wow';
import { summarizeSpecScores } from '../spec-charts/spec-performance';
import {
  FEW_PLAYERS,
  SPEC_TIERS,
  TIER_LIST_ROLES,
  TierListOptions,
  describeTiers,
  percentOfBest,
  roleTierList,
  tierFor,
  tierListOrder
} from './tier-list';

interface Entry {
  key: string;
  score: number;
}

function summary(players: ReadonlyArray<[specId: number, count: number, score: number]>, role: RoleFilter) {
  const bySpec = new Map(players.map(([specId, count, score]) => [specId, { count, score }]));
  return summarizeSpecScores<Entry>(
    definition => {
      const played = bySpec.get(definition.id);
      return played ? Array.from({ length: played.count }, (_, index) => ({ key: `${definition.id}-${index}`, score: played.score })) : [];
    },
    entry => entry.key,
    role);
}

const BLOOD = 250;
const VENGEANCE = 581;
const PROTECTION_PALADIN = 66;
const PROTECTION_WARRIOR = 73;
const BREWMASTER = 268;
const GUARDIAN = 104;
const RESTORATION_DRUID = 105;
const MISTWEAVER = 270;

const tankSummary = summary([
  [GUARDIAN, 1, 1199],
  [BREWMASTER, 3, 1500],
  [PROTECTION_PALADIN, 10, 1899],
  [VENGEANCE, 12, 1900],
  [BLOOD, 10, 2000]
], 'tank');

const tankOptions: TierListOptions<Entry> = {
  role: 'tank',
  title: 'Tank',
  scoreName: 'Tank score',
  rankingsQuery: spec => ({ spec: spec.id })
};

describe('percentOfBest', () => {
  it('rounds down, so a spec never shows more of the best than it has', () => {
    expect(percentOfBest(4750, 5000)).toBe(95);
    expect(percentOfBest(4749, 5000)).toBe(94);
    expect(percentOfBest(5000, 5000)).toBe(100);
    expect(percentOfBest(0, 0)).toBe(0);
  });
});

describe('tierFor', () => {
  it('puts a percentage in the highest tier it reaches', () => {
    expect([100, 95, 94, 85, 84, 75, 74, 60, 59, 0].map(percent => tierFor(percent).label))
      .toEqual(['S', 'S', 'A', 'A', 'B', 'B', 'C', 'C', 'F', 'F']);
    expect(describeTiers()).toBe('S from 95%, A from 85%, B from 75%, C from 60%, F below');
  });
});

describe('roleTierList', () => {
  it('lists DPS first, then Heal, then Tank', () => {
    expect(TIER_LIST_ROLES.map(({ role, title }) => [role, title])).toEqual([['dps', 'DPS'], ['healer', 'Heal'], ['tank', 'Tank']]);
  });

  const tanks = roleTierList(tankSummary, tankOptions);
  const placed = tanks.rows.map(row => [row.tier.label, row.specs.map(spec => spec.name)]);

  it('places each spec by its share of the best spec in the role, and always lists every tier', () => {
    expect(placed).toEqual([
      ['S', ['Blood Death Knight', 'Vengeance Demon Hunter']],
      ['A', ['Protection Paladin']],
      ['B', ['Brewmaster Monk']],
      ['C', []],
      ['F', ['Guardian Druid']]
    ]);
    expect(tanks.rows.map(row => row.tier)).toEqual(SPEC_TIERS);
    expect(tanks.characterCount).toBe(36);
    expect([tanks.role, tanks.title]).toEqual(['tank', 'Tank']);
  });

  it('marks a spec fewer than ten characters played, and lists the specs nobody played apart', () => {
    const specs = tanks.rows.flatMap(row => row.specs);
    expect(specs.filter(spec => spec.fewPlayers).map(spec => [spec.name, spec.count])).toEqual([
      ['Brewmaster Monk', 3],
      ['Guardian Druid', 1]
    ]);
    expect(FEW_PLAYERS).toBe(10);
    expect(tanks.unplayed).toEqual(['Protection Warrior']);
  });

  it('describes each spec for the tooltip and the screen reader, naming the score it was given', () => {
    const [blood] = tanks.rows[0].specs;
    const guardian = tanks.rows[4].specs[0];
    expect(blood.note).toBe('2,000 Tank score · 100% of the best · 10 characters');
    expect(guardian.note).toBe('1,199 Tank score · 59% of the best · only 1 character');
    expect(guardian.label).toBe('Guardian Druid, F tier: 1,199 Tank score, 59% of the best, only 1 character. Open its rankings.');
    expect(blood.art).toBe('assets/spec-art/death-knight-blood.webp');
    expect(tanks.rows[0].specs[1].art).toBe('assets/spec-art/demon-hunter-vengeance.webp');
  });

  it('links each spec to the rankings the caller asks for', () => {
    expect(tanks.rows[0].specs.map(spec => spec.rankingsQuery)).toEqual([{ spec: BLOOD }, { spec: VENGEANCE }]);
  });

  it("keeps the game's order between specs with the same score", () => {
    const healers = roleTierList(summary([[RESTORATION_DRUID, 10, 4000], [MISTWEAVER, 10, 4000]], 'healer'), {
      ...tankOptions, role: 'healer', title: 'Heal'
    });
    expect(healers.rows[0].specs.map(spec => spec.name)).toEqual(['Mistweaver Monk', 'Restoration Druid']);
  });

  it('leaves every tier empty when nobody in the role was scored', () => {
    const empty = roleTierList(summary([], 'dps'), { ...tankOptions, role: 'dps', title: 'DPS' });
    expect(empty.rows.every(row => row.specs.length === 0)).toBe(true);
    expect(empty.characterCount).toBe(0);
    expect(empty.unplayed).toHaveLength(24);
  });
});

describe('tierListOrder', () => {
  it("lists a role's specs as its tier list reads, best first, then the specs nobody played", () => {
    const tanks = roleTierList(tankSummary, tankOptions);

    expect(tierListOrder(tankSummary)).toEqual([BLOOD, VENGEANCE, PROTECTION_PALADIN, BREWMASTER, GUARDIAN, PROTECTION_WARRIOR]);
    expect(tierListOrder(tankSummary).slice(0, -1)).toEqual(tanks.rows.flatMap(row => row.specs.map(spec => spec.id)));
  });

  it("keeps the game's order between specs with the same score, and among the specs nobody played", () => {
    const healers = summary([[RESTORATION_DRUID, 10, 4000], [MISTWEAVER, 10, 4000]], 'healer');
    const unplayed = LEGION_SPECS.filter(spec => spec.role === 'healer' && spec.id !== RESTORATION_DRUID && spec.id !== MISTWEAVER);

    expect(tierListOrder(healers)).toEqual([MISTWEAVER, RESTORATION_DRUID, ...unplayed.map(spec => spec.id)]);
  });
});
