import { describe, expect, it } from 'vitest';
import { specById } from '../../game/wow-specs';
import { Role } from '../../game/wow';
import { mythic } from './raid-logs.fixture';
import { RaidBoss, RaidCharacter, RaidKillDetails, RaidSpec } from './raid-logs.types';
import { specOutputCharts } from './raid-spec-output';

const bosses = ['one', 'two', 'elerethe-renferal'].map((slug, index): RaidBoss =>
  ({ id: index, slug, name: slug, shortName: slug, index, portrait: '' }));

function raidSpec(id: number): RaidSpec {
  const { classId, spec, role } = specById(id)!;
  return { id, classId, name: spec, role };
}

const fire = raidSpec(63);
const enhancement = raidSpec(263);
const blood = raidSpec(250);
const mistweaver = raidSpec(270);

const character = (name: string, former = false): RaidCharacter =>
  ({ name, realm: 'Tauri', classId: 8, race: 1, gender: 0, guild: '', ...(former ? { former: true } : {}) }) as RaidCharacter;

function kill(boss: number, members: Array<[RaidCharacter, RaidSpec, number, number?]>): RaidKillDetails {
  return {
    realm: 'Tauri', logId: boss, boss: bosses[boss], difficulty: mythic, killedAt: boss, fightMs: 1_000,
    faction: 1, wipes: 0, deaths: 0, resurrects: 0, items: [],
    members: members.map(([who, spec, dps, hps = 0]) => ({
      character: who, spec, itemLevel: 860, damage: dps, healing: 0, absorbs: 0, overhealing: 0,
      damageTaken: 0, interrupts: 0, dispels: 0, dps, hps, talents: '', trinkets: []
    }))
  };
}

const rowsFor = (role: Role, kills: RaidKillDetails[], difficulty = 'mythic') =>
  specOutputCharts(bosses, kills, difficulty).find(chart => chart.role === role)!.rows;

const summary = (kills: RaidKillDetails[]) => rowsFor('dps', kills).map(({ name, value }) => [name, value]);

describe('specOutputCharts', () => {
  it('averages each spec over the bosses, best first, with bars measured against the best', () => {
    const rows = rowsFor('dps', [
      kill(0, [[character('A'), fire, 100_000], [character('B'), enhancement, 300_000]]),
      kill(1, [[character('A'), fire, 300_000], [character('B'), enhancement, 500_000]])
    ]);

    expect(rows.map(({ name, value, percent }) => [name, value, percent])).toEqual([
      ['Enhancement Shaman', 400_000, 100],
      ['Fire Mage', 200_000, 50]
    ]);
  });

  it("counts each character's best kill of a boss once, and only the spec's top 10 there", () => {
    const top = Array.from({ length: 10 }, (_, index): [RaidCharacter, RaidSpec, number] => [character(`Top${index}`), fire, 200_000]);
    expect(summary([
      kill(0, [...top, [character('Low'), fire, 10_000]]),
      kill(0, [[character('Top0'), fire, 300_000], [character('Top1'), fire, 50_000]])
    ])).toEqual([['Fire Mage', 210_000]]);
  });

  it('leaves out tanks, healers, former characters and the unscored boss', () => {
    expect(summary([
      kill(0, [[character('A'), fire, 100_000], [character('Old', true), fire, 900_000], [character('T'), blood, 800_000], [character('H'), mistweaver, 700_000]]),
      kill(2, [[character('A'), fire, 5_000_000]])
    ])).toEqual([['Fire Mage', 100_000]]);
  });

  it('averages a spec over the bosses it killed and says how many those are', () => {
    const [mage, shaman] = rowsFor('dps', [
      kill(0, [[character('A'), fire, 400_000], [character('B'), enhancement, 100_000]]),
      kill(1, [[character('B'), enhancement, 300_000]])
    ]);

    expect(mage.value).toBe(400_000);
    expect(mage.note).toBe('400,000 DPS · 100% of the best · only 1 character · 1 of 2 bosses');
    expect(shaman.note).toBe('200,000 DPS · 50% of the best · only 1 character');
  });

  it("links to the spec's rankings, marks specs under 10 characters and keeps text readable on dark class colours", () => {
    const members = Array.from({ length: 10 }, (_, index): [RaidCharacter, RaidSpec, number] => [character(`M${index}`), fire, 200_000]);
    const [mage, shaman] = rowsFor('dps', [kill(0, [...members, [character('B'), enhancement, 100_000]])], 'heroic');

    expect(mage).toMatchObject({ count: 10, fewPlayers: false, lightText: false, rankingsQuery: { difficulty: 'heroic', class: 8, spec: 63 } });
    expect(shaman).toMatchObject({ count: 1, fewPlayers: true, lightText: true });
    expect(mage.label).toBe('Fire Mage: 200,000 DPS, 100% of the best, 10 characters. Open its rankings.');
  });

  it('draws each bar at its exact share, so close specs differ in length', () => {
    const rows = rowsFor('dps', [kill(0, [[character('A'), fire, 100_000], [character('B'), enhancement, 99_500]])]);
    expect(rows.map(({ percent, barPercent }) => [percent, barPercent])).toEqual([[100, 100], [99, 99.5]]);
  });

  it('ranks healers by healing and tanks by their DPS, each against the best of the role', () => {
    const fight = [kill(0, [
      [character('A'), fire, 500_000],
      [character('H'), mistweaver, 20_000, 400_000],
      [character('T'), blood, 250_000, 300_000]
    ])];

    expect(rowsFor('healer', fight)).toMatchObject([{
      name: 'Mistweaver Monk', value: 400_000, percent: 100,
      note: '400,000 HPS · 100% of the best · only 1 character',
      rankingsQuery: { difficulty: 'mythic', role: 'healer', class: 10, spec: 270 }
    }]);
    expect(rowsFor('tank', fight)).toMatchObject([{
      name: 'Blood Death Knight', value: 250_000, percent: 100,
      note: '250,000 DPS · 100% of the best · only 1 character',
      rankingsQuery: { difficulty: 'mythic', role: 'tank', class: 6, spec: 250 }
    }]);
  });

  it('numbers the specs, with the same number on a tie', () => {
    const frost = raidSpec(64);
    const rows = rowsFor('dps', [kill(0, [
      [character('A'), fire, 300_000], [character('B'), frost, 300_000], [character('C'), enhancement, 100_000]
    ])]);
    expect(rows.map(({ rank, name }) => [rank, name])).toEqual([[1, 'Fire Mage'], [1, 'Frost Mage'], [3, 'Enhancement Shaman']]);
  });

  it('lists DPS, Healing and Tank DPS, all empty without kills', () => {
    expect(specOutputCharts(bosses, [], 'mythic').map(({ title, unit, rows }) => [title, unit, rows])).toEqual([
      ['DPS', 'DPS', []],
      ['Healing', 'HPS', []],
      ['Tank DPS', 'DPS', []]
    ]);
  });
});
