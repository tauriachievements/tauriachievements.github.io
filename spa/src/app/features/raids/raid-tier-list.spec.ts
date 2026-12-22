import { describe, expect, it } from 'vitest';
import { specById } from '../../game/wow-specs';
import { RaidCharacter, RaidSpec } from './raid-logs.types';
import { SpecCharacterScore } from './raid-scores';
import { raidTierList, raidTierListOrder } from './raid-tier-list';

function raidSpec(id: number): RaidSpec {
  const spec = specById(id)!;
  return { id, classId: spec.classId, name: spec.spec, role: spec.role };
}

function players(specId: number, count: number, score: number): [RaidSpec, SpecCharacterScore[]] {
  const spec = raidSpec(specId);
  return [spec, Array.from({ length: count }, (_, index): SpecCharacterScore => ({
    character: { name: `${spec.name}${index}`, realm: 'Tauri', classId: spec.classId, race: 1, gender: 0, guild: '' } satisfies RaidCharacter,
    score
  }))];
}

const BLOOD = 250;
const VENGEANCE = 581;
const GUARDIAN = 104;
const MISTWEAVER = 270;
const FIRE = 63;

const tankScores = new Map([
  players(GUARDIAN, 1, 1199),
  players(VENGEANCE, 12, 1900),
  players(BLOOD, 10, 2000)
]);

describe('raidTierList', () => {
  const tanks = raidTierList(tankScores, 'tank', 'Tank', 'mythic');

  it("scores each role's specs against the best of that role", () => {
    expect(tanks.rows.map(row => row.specs.map(spec => spec.name))).toEqual([
      ['Blood Death Knight', 'Vengeance Demon Hunter'],
      [],
      [],
      [],
      ['Guardian Druid']
    ]);
    expect(tanks.characterCount).toBe(23);
  });

  it("links each spec to its role's tab of the rankings on the difficulty, and names the score after that tab", () => {
    expect(tanks.rows[0].specs[0].rankingsQuery).toEqual({ difficulty: 'mythic', role: 'tank', class: 6, spec: BLOOD });
    expect(tanks.rows[0].specs[0].note).toBe('2,000 Tank score · 100% of the best · 10 characters');

    const healers = raidTierList(new Map([players(MISTWEAVER, 10, 4000)]), 'healer', 'Heal', 'heroic');
    expect(healers.rows[0].specs[0].rankingsQuery).toEqual({ difficulty: 'heroic', role: 'healer', class: 10, spec: MISTWEAVER });
    expect(healers.rows[0].specs[0].note).toBe('4,000 Healer score · 100% of the best · 10 characters');

    const damage = raidTierList(new Map([players(FIRE, 10, 4000)]), 'dps', 'DPS', 'normal');
    expect(damage.rows[0].specs[0].rankingsQuery).toEqual({ difficulty: 'normal', role: null, class: 8, spec: FIRE });
    expect(damage.rows[0].specs[0].note).toBe('4,000 DPS score · 100% of the best · 10 characters');
  });
});

describe('raidTierListOrder', () => {
  it("lists a role's specs as its tier list reads, then the specs nobody played", () => {
    expect(raidTierListOrder(tankScores, 'tank')).toEqual([BLOOD, VENGEANCE, GUARDIAN, 73, 66, 268]);
  });
});