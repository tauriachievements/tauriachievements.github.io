import { CLASS_NAMES, RACE_NAMES, ROLE_FILTER_LABELS, Role } from '../../game/wow';
import { characterHash } from '../../shared/fnv1a';

export type ArenaBracketName = '2v2' | '3v3';

export interface CharacterSummary {
  readonly name: string;
  readonly realm: string;
  readonly classId: number;
  readonly race: number;
  readonly gender: number;
  readonly guild: string;
  readonly ladder?: { readonly points: number; readonly rank: number; readonly ranked: number };
  readonly raid?: {
    readonly kills: Readonly<Record<string, number>>;
    readonly difficulty?: string;
    readonly role?: Role;
    readonly score?: number;
    readonly rank?: number;
    readonly ranked?: number;
  };
  readonly mythicPlus?: {
    readonly score: number;
    readonly rank: number;
    readonly ranked: number;
    readonly realmRank: number;
    readonly realmRanked: number;
    readonly key?: { readonly level: number; readonly dungeon: string; readonly timed: boolean };
  };
  readonly arena?: Partial<Readonly<Record<ArenaBracketName, ArenaSummary>>>;
}

export interface ArenaSummary {
  readonly rating: number;
  readonly rank: number;
  readonly ranked: number;
  readonly wins: number;
  readonly games: number;
}

export interface CharacterSummaryFile {
  readonly v: number;
  readonly generatedAt?: string;
  readonly raid: {
    readonly name: string;
    readonly bosses: number;
    readonly difficulties: ReadonlyArray<{ readonly slug: string; readonly name: string; readonly shortName: string }>;
  };
  readonly season: { readonly name: string };
  readonly dungeons: Readonly<Record<string, string>>;
  readonly characters: readonly CharacterSummary[];
}

export const CHARACTER_SUMMARY_DIR = 'assets/data/characters';

export function characterSummaryFile(realm: string, name: string): string {
  const bucket = (characterHash(realm, name) & 0xff).toString(16).padStart(2, '0');
  return `${CHARACTER_SUMMARY_DIR}/${bucket}.json`;
}

export function findCharacterSummary(file: CharacterSummaryFile, realm: string, name: string): CharacterSummary | undefined {
  const folded = name.toLowerCase();
  return file.characters.find(character => character.realm === realm && character.name.toLowerCase() === folded);
}

export function identityLine(character: Pick<CharacterSummary, 'race' | 'classId'>): string {
  return [RACE_NAMES[character.race], CLASS_NAMES[character.classId]].filter(Boolean).join(' ');
}

export interface RaidCard {
  readonly raid: string;
  readonly progress: ReadonlyArray<{ readonly label: string; readonly killed: number; readonly bosses: number }>;
  readonly standing?: { readonly label: string; readonly score: number; readonly rank: number; readonly ranked: number };
}

export function raidCard(file: CharacterSummaryFile, character: CharacterSummary): RaidCard | undefined {
  const raid = character.raid;
  if (!raid) {
    return undefined;
  }

  const difficulties = file.raid.difficulties;
  const progress = difficulties
    .filter(difficulty => (raid.kills[difficulty.slug] ?? 0) > 0)
    .map(difficulty => ({ label: difficulty.name, killed: raid.kills[difficulty.slug], bosses: file.raid.bosses }));
  const difficulty = difficulties.find(entry => entry.slug === raid.difficulty);
  const standing = difficulty && raid.role && raid.score !== undefined && raid.rank !== undefined && raid.ranked !== undefined
    ? { label: `${difficulty.name} ${ROLE_FILTER_LABELS[raid.role]}`, score: raid.score, rank: raid.rank, ranked: raid.ranked }
    : undefined;

  return { raid: file.raid.name, progress, ...(standing ? { standing } : {}) };
}

export interface MythicPlusCard {
  readonly season: string;
  readonly score: number;
  readonly rank: number;
  readonly ranked: number;
  readonly realm: string;
  readonly realmRank: number;
  readonly realmRanked: number;
  readonly key?: { readonly label: string; readonly timed: boolean };
}

export function mythicPlusCard(file: CharacterSummaryFile, character: CharacterSummary): MythicPlusCard | undefined {
  const mythicPlus = character.mythicPlus;
  if (!mythicPlus) {
    return undefined;
  }

  const { key, ...standing } = mythicPlus;
  return {
    season: file.season.name,
    ...standing,
    realm: character.realm,
    ...(key ? { key: { label: `+${key.level} ${file.dungeons[key.dungeon] ?? key.dungeon}`, timed: key.timed } } : {})
  };
}

export interface ArenaRow {
  readonly bracket: ArenaBracketName;
  readonly rating: number;
  readonly rank: number;
  readonly ranked: number;
  readonly wins: number;
  readonly losses: number;
}

const ARENA_BRACKETS: readonly ArenaBracketName[] = ['2v2', '3v3'];

export function arenaRows(character: CharacterSummary): ArenaRow[] {
  return ARENA_BRACKETS.flatMap(bracket => {
    const entry = character.arena?.[bracket];
    return entry
      ? [{ bracket, rating: entry.rating, rank: entry.rank, ranked: entry.ranked, wins: entry.wins, losses: entry.games - entry.wins }]
      : [];
  });
}
