import { describe, expect, it } from 'vitest';
import { MythicPlusDungeon } from './mythic-plus';
import { keyTimesByLevel } from './mythic-plus-key-times';
import { KeyTimeOrder } from './mythic-plus-key-lists';
import { RecordRun } from './mythic-plus-records';

function dungeon(id: string, timerSeconds: number): MythicPlusDungeon {
  return { id, challengeId: 0, shortName: id.toUpperCase(), name: id, timerSeconds, icon: '', runCount: 0, bestScore: 0 };
}

const dungeons = [dungeon('nl', 1980), dungeon('mos', 1440), dungeon('cos', 1800)];

let nextId = 0;
function run(dungeonId: string, keyLevel: number, clearTimeSeconds: number, day = 1): RecordRun {
  return {
    id: `${dungeonId}-${++nextId}`,
    dungeon: dungeonId,
    keyLevel,
    clearTimeSeconds,
    completedAt: new Date(Date.UTC(2026, 8, 16 + day)).toISOString()
  };
}

const outline = (runs: readonly RecordRun[], order: KeyTimeOrder = 'fastest') => keyTimesByLevel(runs, dungeons, order)
  .map(({ level, clears }) => [level, ...clears.map(clear => `${clear.dungeon.id} ${clear.run?.clearTimeSeconds ?? '-'}`)]);

describe('keyTimesByLevel', () => {
  it('lists every level with a run, highest first, each with the fastest clear of its dungeons', () => {
    expect(outline([
      run('nl', 17, 1500), run('nl', 17, 1400), run('mos', 17, 1300), run('cos', 17, 1200),
      run('nl', 20, 1900), run('mos', 20, 1200), run('cos', 20, 1700)
    ])).toEqual([
      [20, 'nl 1900', 'mos 1200', 'cos 1700'],
      [17, 'nl 1400', 'mos 1300', 'cos 1200']
    ]);
  });

  it('gives each dungeon its slowest clear on the slowest list, over the timer too', () => {
    expect(outline([
      run('nl', 17, 1400), run('nl', 17, 13926), run('nl', 17, 1500), run('mos', 17, 1300),
      run('nl', 20, 1900), run('cos', 20, 1700), run('cos', 20, 1750)
    ], 'slowest')).toEqual([
      [20, 'nl 1900', 'cos 1750', 'mos -'],
      [17, 'nl 13926', 'mos 1300', 'cos -']
    ]);
  });

  it('puts the dungeons nobody has finished at a level after the finished ones', () => {
    expect(outline([run('cos', 25, 1580)])).toEqual([[25, 'cos 1580', 'nl -', 'mos -']]);
  });

  it('counts a clear over the timer', () => {
    expect(outline([run('mos', 24, 1970)])).toEqual([[24, 'mos 1970', 'nl -', 'cos -']]);
  });

  it('gives an equal time to the group that set it first', () => {
    const later = run('nl', 10, 1000, 5);
    const earlier = run('nl', 10, 1000, 2);

    expect(keyTimesByLevel([later, earlier], dungeons, 'fastest')[0].clears[0].run).toBe(earlier);
    expect(keyTimesByLevel([later, earlier], dungeons, 'slowest')[0].clears[0].run).toBe(earlier);
  });

  it('skips a run of a dungeon the season does not list', () => {
    expect(outline([run('kara', 22, 1000), run('nl', 3, 900)])).toEqual([[3, 'nl 900', 'mos -', 'cos -']]);
  });
});
