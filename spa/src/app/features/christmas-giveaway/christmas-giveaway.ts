import { Role } from '../../game/wow';
import { samePlaceBy, sharedPlaces } from '../../shared/places';

export const CHRISTMAS_GIVEAWAY_FILE = 'assets/data/christmas-giveaway.snapshot.json';

export type GiveawaySortKey = 'achievementPoints' | 'honorableKills' | 'mythicPlusScore' | 'raidScore' | 'rating2v2';

export const GIVEAWAY_COLUMNS: ReadonlyArray<{ key: GiveawaySortKey; label: string; name: string; digits: string }> = [
  { key: 'achievementPoints', label: 'Ach', name: 'achievement points', digits: '1.0-0' },
  { key: 'honorableKills', label: 'HK', name: 'honorable kills', digits: '1.0-0' },
  { key: 'mythicPlusScore', label: 'M+', name: 'Mythic+ score', digits: '1.0-1' },
  { key: 'raidScore', label: 'Raid', name: 'raid score', digits: '1.0-0' },
  { key: 'rating2v2', label: '2v2', name: '2v2 rating', digits: '1.0-0' }
];

export const MAX_GIVEAWAY_PICKS = 5;

export const MIN_GIVEAWAY_PICKS = 2;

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

export interface GiveawayResult {
  character: GiveawayCharacter;
  points: Record<GiveawaySortKey, number>;
  total: number;
  place: number;
}

function statPoints(picked: readonly GiveawayCharacter[], key: GiveawaySortKey): Map<GiveawayCharacter, number> {
  const ordered = sortGiveaway(picked, key, 'desc');
  const places = sharedPlaces(ordered, samePlaceBy(character => character[key] ?? 0));
  return new Map(ordered.map((character, index) => [character, picked.length + 1 - places[index]]));
}

export function rankGiveaway(picked: readonly GiveawayCharacter[]): GiveawayResult[] {
  const pointsByStat = GIVEAWAY_COLUMNS.map(({ key }) => ({ key, points: statPoints(picked, key) }));
  const ranked = sortGiveaway(picked, 'achievementPoints', 'desc')
    .map(character => {
      const points = Object.fromEntries(
        pointsByStat.map(stat => [stat.key, stat.points.get(character) ?? 0])
      ) as Record<GiveawaySortKey, number>;
      return { character, points, total: Object.values(points).reduce((sum, value) => sum + value, 0) };
    })
    .sort((a, b) => b.total - a.total);
  const places = sharedPlaces(ranked, samePlaceBy(result => result.total));
  return ranked.map((result, index) => ({ ...result, place: places[index] }));
}
