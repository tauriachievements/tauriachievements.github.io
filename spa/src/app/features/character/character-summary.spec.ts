import { describe, expect, it } from 'vitest';
import { fnv1a } from '../../shared/fnv1a';
import {
  CharacterSummary,
  CharacterSummaryFile,
  arenaRows,
  characterSummaryFile,
  findCharacterSummary,
  identityLine,
  mythicPlusCard,
  raidCard
} from './character-summary';

const xyhop: CharacterSummary = {
  name: 'Xyhop',
  realm: 'Evermoon',
  classId: 5,
  race: 10,
  gender: 1,
  guild: 'Competence Optional',
  ladder: { points: 20685, rank: 9, ranked: 212605 },
  raid: { kills: { heroic: 7, mythic: 3 }, difficulty: 'mythic', role: 'healer', score: 4541, rank: 56, ranked: 1863 },
  mythicPlus: { score: 1324.9, rank: 356, ranked: 19097, realmRank: 319, realmRanked: 17179, key: { level: 17, dungeon: 'dht', timed: true } },
  arena: {
    '3v3': { rating: 1890, rank: 40, ranked: 300, wins: 52, games: 101 },
    '2v2': { rating: 1177, rank: 413, ranked: 1097, wins: 14, games: 40 }
  }
};

const file: CharacterSummaryFile = {
  v: 1,
  generatedAt: '2026-12-18T11:50:50Z',
  raid: {
    name: 'The Emerald Nightmare',
    bosses: 7,
    difficulties: [
      { slug: 'mythic', name: 'Mythic', shortName: 'M' },
      { slug: 'heroic', name: 'Heroic', shortName: 'HC' },
      { slug: 'normal', name: 'Normal', shortName: 'N' }
    ]
  },
  season: { name: 'Season 1 - Patch 7.0.3' },
  dungeons: { dht: 'Darkheart Thicket', hov: 'Halls of Valor' },
  characters: [xyhop]
};

describe('characterSummaryFile', () => {
  it('names the bucket the build script writes the character into', () => {
    const bucket = (fnv1a('Evermoon/xyhop') & 0xff).toString(16).padStart(2, '0');

    expect(characterSummaryFile('Evermoon', 'Xyhop')).toBe(`assets/data/characters/${bucket}.json`);
    expect(characterSummaryFile('Evermoon', 'XYHOP')).toBe(characterSummaryFile('Evermoon', 'xyhop'));
  });
});

describe('findCharacterSummary', () => {
  it('finds the character whatever the case of the name, on its realm only', () => {
    expect(findCharacterSummary(file, 'Evermoon', 'xyhop')).toBe(xyhop);
    expect(findCharacterSummary(file, 'Tauri', 'Xyhop')).toBeUndefined();
  });
});

describe('identityLine', () => {
  it('names the race and the class', () => {
    expect(identityLine(xyhop)).toBe('Blood Elf Priest');
    expect(identityLine({ ...xyhop, race: 0 })).toBe('Priest');
  });
});

describe('raidCard', () => {
  it('lists the difficulties the character killed something on, hardest first, and the standing on the hardest', () => {
    expect(raidCard(file, xyhop)).toEqual({
      raid: 'The Emerald Nightmare',
      progress: [
        { label: 'Mythic', killed: 3, bosses: 7 },
        { label: 'Heroic', killed: 7, bosses: 7 }
      ],
      standing: { label: 'Mythic Healer', score: 4541, rank: 56, ranked: 1863 }
    });
  });

  it('has nothing to show for a character without raid kills', () => {
    expect(raidCard(file, { ...xyhop, raid: undefined })).toBeUndefined();
  });
});

describe('mythicPlusCard', () => {
  it('shows the score, the ranks and the best key with its dungeon', () => {
    expect(mythicPlusCard(file, xyhop)).toEqual({
      season: 'Season 1 - Patch 7.0.3',
      score: 1324.9,
      rank: 356,
      ranked: 19097,
      realm: 'Evermoon',
      realmRank: 319,
      realmRanked: 17179,
      key: { label: '+17 Darkheart Thicket', timed: true }
    });
  });

  it('has nothing to show for a character without runs', () => {
    expect(mythicPlusCard(file, { ...xyhop, mythicPlus: undefined })).toBeUndefined();
  });
});

describe('arenaRows', () => {
  it('lists each bracket the character is on, 2v2 first, with the losses worked out', () => {
    expect(arenaRows(xyhop)).toEqual([
      { bracket: '2v2', rating: 1177, rank: 413, ranked: 1097, wins: 14, losses: 26 },
      { bracket: '3v3', rating: 1890, rank: 40, ranked: 300, wins: 52, losses: 49 }
    ]);
    expect(arenaRows({ ...xyhop, arena: undefined })).toEqual([]);
  });
});
