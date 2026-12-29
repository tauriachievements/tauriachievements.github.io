import { RaidMember } from './raid-logs.types';

export interface RankedMember {
  member: RaidMember;
  amount: number;
  share: number;
  bar: number;
}

type CountId = 'interrupts' | 'dispels';

export interface MemberCount {
  id: CountId;
  label: string;
  total: string;
  rows: RankedMember[];
}

const COUNTS: ReadonlyArray<{ id: CountId; label: string; unit: string }> = [
  { id: 'interrupts', label: 'Interrupts', unit: 'interrupt' },
  { id: 'dispels', label: 'Dispels', unit: 'dispel' }
];

export function rankMembers(members: readonly RaidMember[], amountOf: (member: RaidMember) => number): RankedMember[] {
  const amounts = members.map(member => ({ member, amount: amountOf(member) }));
  const total = amounts.reduce((sum, entry) => sum + entry.amount, 0);
  const top = Math.max(1, ...amounts.map(entry => entry.amount));
  return amounts
    .sort((a, b) => b.amount - a.amount || a.member.character.name.localeCompare(b.member.character.name))
    .map(({ member, amount }) => ({
      member,
      amount,
      share: total > 0 ? (amount / total) * 100 : 0,
      bar: (amount / top) * 100
    }));
}

export function overhealingShare({ healing, absorbs, overhealing }: RaidMember): number | undefined {
  const cast = healing + absorbs + overhealing;
  return cast > 0 ? (overhealing / cast) * 100 : undefined;
}

export function memberCounts(members: readonly RaidMember[]): MemberCount[] {
  return COUNTS.flatMap(({ id, label, unit }) => {
    const rows = rankMembers(members, member => member[id]).filter(row => row.amount > 0);
    const total = rows.reduce((sum, row) => sum + row.amount, 0);
    return total > 0 ? [{ id, label, rows, total: `${total.toLocaleString('en-US')} ${unit}${total === 1 ? '' : 's'}` }] : [];
  });
}
