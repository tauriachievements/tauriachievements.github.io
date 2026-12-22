import { describe, expect, it } from 'vitest';
import {
  ArenaCharacterData,
  arenaCharacterFile,
  arenaCharacterKey,
  arenaCharacterLink,
  arenaStanding,
  findArenaCharacter,
  gamesIn
} from './arena-character';
import { fnv1a } from '../../shared/fnv1a';
import { ArenaLadderFile, ArenaPlayer } from './arena-games';

const data: ArenaCharacterData = {
  v: 2,
  seasonStart: '2026-09-16T00:00:00+02:00',
  scannedAt: '2026-11-08T00:47:37.310Z',
  maps: { 572: 'Ruins of Lordaeron', 1505: 'Nagrand Arena' },
  players: [
    ['Diaara', 'Evermoon', 9, 8, 1, 1, 'Endless'],
    ['Zbafromtemu', 'Evermoon', 2, 6, 1, 1, 'Endless'],
    ['Heaven', 'Tauri', 11, 6, 1, 1, ''],
    ['', 'Evermoon', 0, 0, 0, 0, '']
  ],
  characters: [
    [0, [
      [100, 2, 1000, 60, 572, 0, 267, 1900, -14, 1980, -9, 500, 600, 700, 0, 1, [[1, 65, 1700, 300, 400, 1]], [[2, 105, 1750, 900, 50, 0], [3, 0, 1400, 10, 20, 0]]],
      [103, 3, 2000, 152, 1505, 1, 267, 1886, 15, 1969, 12, 12246176, 2506354, 12321844, 1, 0, [[1, 65, 1702, 1, 1, 0]], [[2, 105, 1763, 1, 1, 0]]]
    ]],
    [2, [
      [100, 2, 1000, 60, 572, 1, 105, 1700, 14, 1750, 9, 1, 1, 1, 0, 0, [[3, 0, 1400, 1, 1, 0]], [[0, 267, 1980, 1, 1, 0], [1, 65, 1700, 1, 1, 0]]]
    ]]
  ]
};

function ladderPlayer(name: string, rating: number, games: number, extra: Partial<ArenaPlayer> = {}): ArenaPlayer {
  return {
    guid: rating, realm: 'Evermoon', name, class: 9, race: 8, gender: 1, faction: 1, guild: '', spec: 267,
    games, wins: Math.floor(games / 2), weekGames: 0, weekWins: 0, rating, peakRating: rating, weekPeakRating: 0,
    ...extra
  };
}

describe('arena character files', () => {
  it('finds a character in the same file whatever the case of the name', () => {
    const key = fnv1a('Evermoon/diaara').toString(16).padStart(8, '0');

    expect(arenaCharacterKey('Evermoon', 'Diaara')).toBe(key);
    expect(arenaCharacterKey('Evermoon', 'DIAARA')).toBe(key);
    expect(arenaCharacterKey('Evermoon', 'Bushkidô')).toMatch(/^[0-9a-f]{8}$/);
    expect(arenaCharacterFile('Evermoon', 'Diaara')).toBe(`assets/data/arena-characters/${key}.json`);
  });

  it('links to the PvP section of the character profile', () => {
    expect(arenaCharacterLink({ name: 'Diaara', realm: 'Evermoon' })).toEqual(['/diaara-evermoon', 'pvp']);
  });
});

describe('findArenaCharacter', () => {
  it('decodes the character and their games from their own side', () => {
    const character = findArenaCharacter(data, 'Evermoon', 'diaara');

    expect(character?.person).toEqual({ name: 'Diaara', realm: 'Evermoon', classId: 9, race: 8, gender: 1, faction: 1, guild: 'Endless' });
    expect(character?.scannedAt).toBe('2026-11-08T00:47:37.310Z');
    const [first, second] = character?.games ?? [];
    expect(first).toEqual({
      matchId: 100, bracket: '2v2', start: 1000, lengthSeconds: 60, mapId: 572, map: 'Ruins of Lordaeron', won: false,
      spec: 267, rating: 1900, ratingChange: -14, mmr: 1980, mmrChange: -9,
      damage: 500, healing: 600, damageTaken: 700, killingBlows: 0, deaths: 1,
      teammates: [{ person: expect.objectContaining({ name: 'Zbafromtemu' }), spec: 65, mmr: 1700, damage: 300, healing: 400, killingBlows: 1 }],
      opponents: [
        { person: expect.objectContaining({ name: 'Heaven', realm: 'Tauri' }), spec: 105, mmr: 1750, damage: 900, healing: 50, killingBlows: 0 },
        { person: expect.objectContaining({ name: '' }), spec: 0, mmr: 1400, damage: 10, healing: 20, killingBlows: 0 }
      ]
    });
    expect(second.bracket).toBe('3v3');
    expect(second.won).toBe(true);
    expect(second.map).toBe('Nagrand Arena');
  });

  it('finds nobody under another realm, a name not in the file, or a nameless player', () => {
    expect(findArenaCharacter(data, 'Tauri', 'Diaara')).toBeUndefined();
    expect(findArenaCharacter(data, 'Evermoon', 'Nobody')).toBeUndefined();
    expect(findArenaCharacter(data, 'Evermoon', '')).toBeUndefined();
  });

  it('keeps one bracket at a time', () => {
    const character = findArenaCharacter(data, 'Evermoon', 'Diaara')!;

    expect(gamesIn(character, '2v2').map(game => game.matchId)).toEqual([100]);
    expect(gamesIn(character, '3v3').map(game => game.matchId)).toEqual([103]);
  });
});

describe('arenaStanding', () => {
  const ladder: ArenaLadderFile = {
    version: 2,
    bracket: '2v2',
    seasonStart: '2026-09-16T00:00:00+02:00',
    generatedAt: '2026-11-08T06:06:01Z',
    previousGeneratedAt: '2026-11-08T00:47:38Z',
    players: [
      ladderPlayer('Top', 2700, 300, { previousRating: 2700, previousGames: 300 }),
      ladderPlayer('Diaara', 2561, 218, { previousRating: 2540, previousGames: 216 }),
      ...Array.from({ length: 198 }, (_, index) => ladderPlayer(`Filler${index}`, 2000 - index, 60, { previousRating: 2000 - index, previousGames: 60 })),
      ladderPlayer('Newbie', 2650, 10, { previousRating: 2650, previousGames: 10 })
    ]
  };

  it('places the character as the Arena table does and names their title', () => {
    const standing = arenaStanding(ladder, 'Evermoon', 'diaara');

    expect(standing?.player.name).toBe('Diaara');
    expect(standing?.rank).toBe(2);
    expect(standing?.activePlayers).toBe(200);
    expect(standing?.title?.title.name).toBe('Gladiator');
    expect(standing?.change).toEqual({ rank: 0, value: 21, isNew: false });
  });

  it('gives a player under the minimum games no title, and their place after the active players', () => {
    const standing = arenaStanding(ladder, 'Evermoon', 'Newbie');

    expect(standing?.rank).toBe(201);
    expect(standing?.title).toBeUndefined();
  });

  it('finds nobody who is not on the ladder', () => {
    expect(arenaStanding(ladder, 'Tauri', 'Diaara')).toBeUndefined();
  });

  it('shares the rank of a player above on the same rating', () => {
    const tied = { ...ladder, players: [...ladder.players, ladderPlayer('Twin', 2561, 400, { guid: 99999 })] };

    expect(arenaStanding(tied, 'Evermoon', 'Twin')?.rank).toBe(2);
    expect(arenaStanding(tied, 'Evermoon', 'Diaara')?.rank).toBe(2);
    expect(arenaStanding(tied, 'Evermoon', 'Filler0')?.rank).toBe(4);
  });
});
