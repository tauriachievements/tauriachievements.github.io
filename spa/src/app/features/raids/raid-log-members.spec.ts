import { describe, expect, it } from 'vitest';
import { memberCounts, overhealingShare, rankMembers } from './raid-log-members';
import { RaidMember } from './raid-logs.types';

function member(name: string, values: Partial<RaidMember> = {}): RaidMember {
  return {
    character: { name, realm: 'Tauri', classId: 5, race: 1, gender: 0, guild: '' },
    itemLevel: 870,
    damage: 0,
    healing: 0,
    absorbs: 0,
    overhealing: 0,
    damageTaken: 0,
    interrupts: 0,
    dispels: 0,
    dps: 0,
    hps: 0,
    talents: '',
    trinkets: [],
    ...values
  };
}

const names = (rows: ReadonlyArray<{ member: RaidMember }>) => rows.map(row => row.member.character.name);

describe('rankMembers', () => {
  it('orders the members by amount, then by name on a tie', () => {
    const members = [member('Zora', { damage: 50 }), member('Anna', { damage: 50 }), member('Light', { damage: 100 })];

    expect(names(rankMembers(members, entry => entry.damage))).toEqual(['Light', 'Anna', 'Zora']);
  });

  it('gives each member a share of the raid and a bar measured against the top member', () => {
    const [first, second] = rankMembers([member('Light', { damage: 150 }), member('Kael', { damage: 50 })], entry => entry.damage);

    expect([first.share, second.share]).toEqual([75, 25]);
    expect(first.bar).toBe(100);
    expect(second.bar).toBeCloseTo(33.33, 2);
  });

  it('keeps every share and bar at zero when nobody did any', () => {
    expect(rankMembers([member('Light')], entry => entry.damage)).toMatchObject([{ amount: 0, share: 0, bar: 0 }]);
  });
});

describe('overhealingShare', () => {
  it('is the overhealing out of healing, absorbs and overhealing together', () => {
    expect(overhealingShare(member('Light', { healing: 40, absorbs: 20, overhealing: 40 }))).toBe(40);
  });

  it('is zero for a healer who wasted nothing', () => {
    expect(overhealingShare(member('Light', { healing: 40 }))).toBe(0);
  });

  it('is unknown for a member who never healed', () => {
    expect(overhealingShare(member('Kael'))).toBeUndefined();
  });
});

describe('memberCounts', () => {
  it('lists only the members who interrupted or dispelled, the most first', () => {
    const [interrupts, dispels] = memberCounts([
      member('Kael', { interrupts: 1 }),
      member('Light', { dispels: 6 }),
      member('Zora', { interrupts: 3, dispels: 2 })
    ]);

    expect([interrupts.label, names(interrupts.rows)]).toEqual(['Interrupts', ['Zora', 'Kael']]);
    expect([dispels.label, names(dispels.rows)]).toEqual(['Dispels', ['Light', 'Zora']]);
    expect(interrupts.rows.map(row => row.amount)).toEqual([3, 1]);
  });

  it('writes the total of the raid with its unit', () => {
    expect(memberCounts([member('Kael', { interrupts: 1, dispels: 700 }), member('Light', { dispels: 500 })]).map(count => count.total))
      .toEqual(['1 interrupt', '1,200 dispels']);
  });

  it('leaves out what nobody did', () => {
    expect(memberCounts([member('Light', { dispels: 4 })]).map(count => count.id)).toEqual(['dispels']);
    expect(memberCounts([member('Light')])).toEqual([]);
  });
});
