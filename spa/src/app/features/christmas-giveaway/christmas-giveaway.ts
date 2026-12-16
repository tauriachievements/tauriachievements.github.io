import { Role } from '../../game/wow';

export const CHRISTMAS_GIVEAWAY_FILE = 'assets/data/christmas-giveaway.snapshot.json';

export type GiveawaySortKey = 'achievementPoints' | 'honorableKills' | 'mythicPlusScore' | 'raidScore' | 'rating2v2';

export type GiveawaySortDirection = 'asc' | 'desc';

export interface GiveawayCharacter {
  name: string;
  realm: string;
  notFound?: boolean;
  classId?: number;
  guild?: string;
  achievementPoints?: number;
  honorableKills?: number;
  mythicPlusScore?: number;
  raidScore?: number;
  raidRole?: Role;
  rating2v2?: number;
}

export interface ChristmasGiveawayFile {
  version: number;
  generatedAt?: string;
  raid?: { name: string; difficulty: string };
  characters: GiveawayCharacter[];
}

export function sortGiveaway(
  characters: readonly GiveawayCharacter[],
  key: GiveawaySortKey,
  direction: GiveawaySortDirection
): GiveawayCharacter[] {
  const sign = direction === 'desc' ? -1 : 1;
  return [...characters].sort((a, b) =>
    Number(!!a.notFound) - Number(!!b.notFound)
    || sign * ((a[key] ?? 0) - (b[key] ?? 0))
    || a.name.localeCompare(b.name));
}
