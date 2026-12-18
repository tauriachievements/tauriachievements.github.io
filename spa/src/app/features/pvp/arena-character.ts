import { REALMS, Realm, realmSlug } from '../../game/wow';
import { ScanChange } from '../../shared/scan-change';
import {
  ARENA_TITLES,
  ArenaBracket,
  ArenaLadderFile,
  ArenaPlayerRow,
  DEFAULT_MIN_GAMES,
  TitleCutoff,
  arenaPlayerKey,
  arenaRatingChanges,
  getTitle,
  getTitleCutoffs,
  sortArenaRows,
  toArenaRows
} from './arena-games';

export type ArenaDataPlayer = readonly [
  name: string, realm: string, classId: number, race: number, gender: number, faction: number, guild: string
];
export type ArenaDataSlot = readonly [
  player: number, spec: number, mmr: number, damage: number, healing: number, killingBlows: number
];
export type ArenaDataGame = readonly [
  matchId: number, teamSize: number, start: number, lengthSeconds: number, mapId: number, won: number,
  spec: number, rating: number, ratingChange: number, mmr: number, mmrChange: number,
  damage: number, healing: number, damageTaken: number, killingBlows: number, deaths: number,
  teammates: readonly ArenaDataSlot[], opponents: readonly ArenaDataSlot[]
];

export interface ArenaCharacterData {
  readonly v: number;
  readonly seasonStart: string | null;
  readonly scannedAt: string | null;
  readonly maps: Readonly<Record<string, string>>;
  readonly players: readonly ArenaDataPlayer[];
  readonly characters: ReadonlyArray<readonly [player: number, games: readonly ArenaDataGame[]]>;
}

export interface ArenaPerson {
  readonly name: string;
  readonly realm: string;
  readonly classId: number;
  readonly race: number;
  readonly gender: number;
  readonly faction: number;
  readonly guild: string;
}

export interface ArenaSlot {
  readonly person: ArenaPerson;
  readonly spec: number;
  readonly mmr: number;
  readonly damage: number;
  readonly healing: number;
  readonly killingBlows: number;
}

export interface ArenaGame {
  readonly matchId: number;
  readonly bracket: ArenaBracket;
  readonly start: number;
  readonly lengthSeconds: number;
  readonly mapId: number;
  readonly map: string;
  readonly won: boolean;
  readonly spec: number;
  readonly rating: number;
  readonly ratingChange: number;
  readonly mmr: number;
  readonly mmrChange: number;
  readonly damage: number;
  readonly healing: number;
  readonly damageTaken: number;
  readonly killingBlows: number;
  readonly deaths: number;
  readonly teammates: readonly ArenaSlot[];
  readonly opponents: readonly ArenaSlot[];
}

export interface ArenaCharacter {
  readonly person: ArenaPerson;
  readonly games: readonly ArenaGame[];
  readonly scannedAt: string | null;
  readonly seasonStart: string | null;
}

export interface ArenaStanding {
  readonly player: ArenaPlayerRow;
  readonly rank: number;
  readonly activePlayers: number;
  readonly title: TitleCutoff | undefined;
  readonly change: ScanChange | undefined;
}

export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function arenaCharacterKey(realm: string, name: string): string {
  return fnv1a(`${realm}/${name.toLowerCase()}`).toString(16).padStart(8, '0');
}

export function arenaCharacterFile(realm: string, name: string): string {
  return `assets/data/arena-characters/${arenaCharacterKey(realm, name)}.json`;
}

export function arenaCharacterLink(person: Pick<ArenaPerson, 'name' | 'realm'>): string[] {
  return ['/arena', 'character', realmSlug(person.realm), person.name];
}

export function realmFromSlug(slug: string): Realm | undefined {
  return REALMS.find(realm => realmSlug(realm) === slug.toLowerCase());
}

export function samePerson(left: Pick<ArenaPerson, 'name' | 'realm'>, right: Pick<ArenaPerson, 'name' | 'realm'>): boolean {
  return left.realm === right.realm && left.name.toLowerCase() === right.name.toLowerCase();
}

export function findArenaCharacter(data: ArenaCharacterData, realm: string, name: string): ArenaCharacter | undefined {
  if (!name) {
    return undefined;
  }

  const people = data.players.map(toPerson);
  const entry = data.characters.find(([player]) => samePerson(people[player], { name, realm }));
  if (!entry) {
    return undefined;
  }

  const slot = ([player, spec, mmr, damage, healing, killingBlows]: ArenaDataSlot): ArenaSlot =>
    ({ person: people[player], spec, mmr, damage, healing, killingBlows });
  const games = entry[1].map((game): ArenaGame => ({
    matchId: game[0],
    bracket: game[1] === 3 ? '3v3' : '2v2',
    start: game[2],
    lengthSeconds: game[3],
    mapId: game[4],
    map: data.maps[game[4]] ?? 'Unknown arena',
    won: game[5] === 1,
    spec: game[6],
    rating: game[7],
    ratingChange: game[8],
    mmr: game[9],
    mmrChange: game[10],
    damage: game[11],
    healing: game[12],
    damageTaken: game[13],
    killingBlows: game[14],
    deaths: game[15],
    teammates: game[16].map(slot),
    opponents: game[17].map(slot)
  }));

  return { person: people[entry[0]], games, scannedAt: data.scannedAt, seasonStart: data.seasonStart };
}

export function gamesIn(character: ArenaCharacter, bracket: ArenaBracket): ArenaGame[] {
  return character.games.filter(game => game.bracket === bracket);
}

export function arenaStanding(ladder: ArenaLadderFile, realm: string, name: string): ArenaStanding | undefined {
  const rows = sortArenaRows(toArenaRows(ladder.players, DEFAULT_MIN_GAMES), 'rating', 'desc');
  const index = rows.findIndex(row => samePerson(row, { name, realm }));
  if (index < 0) {
    return undefined;
  }

  const player = rows[index];
  const cutoffs = getTitleCutoffs(rows, ARENA_TITLES[ladder.bracket]);
  return {
    player,
    rank: index + 1,
    activePlayers: rows.filter(row => row.isActive).length,
    title: player.isActive ? getTitle(player.rating, cutoffs) : undefined,
    change: arenaRatingChanges(ladder, DEFAULT_MIN_GAMES).get(arenaPlayerKey(player))
  };
}

function toPerson([name, realm, classId, race, gender, faction, guild]: ArenaDataPlayer): ArenaPerson {
  return { name, realm, classId, race, gender, faction, guild };
}
