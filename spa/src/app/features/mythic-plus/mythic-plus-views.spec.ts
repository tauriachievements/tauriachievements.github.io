import { describe, expect, it } from 'vitest';
import { MythicPlusDungeon, MythicPlusMember, MythicPlusRun, WeekType } from './mythic-plus';
import { dungeonTimers } from './mythic-plus-activity';
import { rankGuilds } from './mythic-plus-guild';
import {
  bestRunCells,
  bestRunTitle,
  keyLabel,
  nextRunSort,
  rankWidth,
  runSortLabel,
  scoreGainMembers,
  scoreGains,
  toGuildRow,
  toMemberView,
  toRunView,
  viewScoreGain
} from './mythic-plus-views';

function dungeon(id: string): MythicPlusDungeon {
  return { id, challengeId: 1, shortName: id.toUpperCase(), name: id, timerSeconds: 1800, icon: '', runCount: 1, bestScore: 0 };
}

function member(name: string, realm = 'Evermoon'): MythicPlusMember {
  return { name, realm, class: 1, race: 1, gender: 0, spec: 'Arms', role: 'dps' };
}

describe('toMemberView', () => {
  it('names the race, a Pandaren of either faction as Pandaren', () => {
    expect([10, 25, 26].map(race => toMemberView({ ...member('Pretz'), race }).raceName))
      .toEqual(['Blood Elf', 'Pandaren', 'Pandaren']);
  });

  it('names a race it does not know as an unknown race', () => {
    expect(toMemberView({ ...member('Pretz'), race: 99 }).raceName).toBe('Unknown race');
  });
});

function run(
  dungeonId: string,
  keyLevel: number,
  completedAt: string,
  roster: MythicPlusMember[] = [],
  clearTimeSeconds = 1500,
  week: WeekType = 'fortified'
): MythicPlusRun {
  return {
    id: `${dungeonId}-${keyLevel}-${completedAt}`, dungeon: dungeonId, keyLevel, clearTimeSeconds, score: 100 + keyLevel,
    completedAt, affixes: [], week, roster
  };
}

describe('toRunView', () => {
  const colors = { tiers: undefined, dungeons: 9 };

  it('carries the run score and the half of it the run adds to a player score', () => {
    const view = toRunView(run('cos', 18, '2026-11-01T20:00:00.000Z'), dungeon('cos'), new Map(), colors);
    expect([view.score, view.points]).toEqual([118, 59]);
  });

  it('carries the reason an invalid run does not count, and none for a valid run', () => {
    const reason = 'Court of Stars +17 or higher, before the 9 November fixes';

    expect(toRunView({ ...run('cos', 18, '2026-11-01T20:00:00.000Z'), invalid: reason }, dungeon('cos'), new Map(), colors).invalid)
      .toBe(reason);
    expect(toRunView(run('cos', 12, '2026-11-01T20:00:00.000Z'), dungeon('cos'), new Map(), colors).invalid)
      .toBeUndefined();
  });

  it('carries the video listed for the run, and none for a run without one', () => {
    const videos = [{ dungeon: 'cos', player: 'Pretz', completedAt: '2026-11-01T20:00Z', url: 'https://www.youtube.com/watch?v=b5DZMFugfXY' }];
    const filmed = run('cos', 25, '2026-11-01T20:00:12.000Z', [member('Pretz')]);

    expect(toRunView(filmed, dungeon('cos'), new Map(), colors, videos).video).toBe('https://www.youtube.com/watch?v=b5DZMFugfXY');
    expect(toRunView({ ...filmed, completedAt: '2026-11-02T20:00:12.000Z' }, dungeon('cos'), new Map(), colors, videos).video)
      .toBeUndefined();
  });
});

describe('rankWidth', () => {
  it('measures the widest rank on the page, half a digit for its comma, so every card gets the same rank column', () => {
    expect(rankWidth([{ rank: 38038 }, { rank: 7975 }, { rank: 81427 }])).toBe(5.5);
    expect(rankWidth([{ rank: 1 }, { rank: 25 }])).toBe(2);
  });

  it('leaves out invalid runs, which show a dash instead of their rank', () => {
    expect(rankWidth([{ rank: 4 }, { rank: 120000, invalid: 'Over the limit' }])).toBe(1);
  });

  it('is one digit for an empty page', () => {
    expect(rankWidth([])).toBe(1);
  });
});

describe('bestRunCells', () => {
  const dungeons = [dungeon('nl'), dungeon('dht'), dungeon('cos')];
  const nlFortified = run('nl', 21, '2026-10-30T20:11:37.000Z');
  const nlTyrannical = run('nl', 18, '2026-10-29T20:00:00.000Z', [], 1900, 'tyrannical');
  const dht = run('dht', 20, '2026-10-30T17:41:00.000Z');
  const player = {
    weekBests: new Map([['nl', { fortified: nlFortified, tyrannical: nlTyrannical }], ['dht', { fortified: dht }]])
  };

  it('marks the best runs finished after the last scan as the ones that raised the score', () => {
    expect(bestRunCells(player, dungeons, { since: '2026-10-30T17:43:31Z', earlierBests: new Map() })
      .map(cell => cell?.raisedScore)).toEqual([true, false, undefined]);
  });

  it('marks no run when there is no score gain to explain', () => {
    expect(bestRunCells(player, dungeons).map(cell => cell?.raisedScore)).toEqual([false, false, undefined]);
  });

  it('names the best key of the same week each raised key replaced', () => {
    const earlierBests = new Map([
      ['nl', { fortified: run('nl', 17, '2026-10-21T19:00:00.000Z', [], 1900), tyrannical: nlTyrannical }],
      ['dht', { fortified: run('dht', 19, '2026-10-20T19:00:00.000Z') }]
    ]);
    const cells = bestRunCells(player, dungeons, { since: '2026-10-29T21:00:00Z', earlierBests });

    expect(cells.map(cell => cell?.week)).toEqual(['fortified', 'fortified', undefined]);
    expect(cells.map(cell => cell?.previousBest)).toEqual([
      { keyLevel: 17, timed: false, points: 58.5 },
      { keyLevel: 19, timed: true, points: 59.5 },
      undefined
    ]);
  });

  it('lists the best key of each week with the points it adds', () => {
    expect(bestRunCells(player, dungeons).map(cell => cell?.weeks)).toEqual([
      [
        { week: 'fortified', keyLevel: 21, timed: true, points: 60.5, raisedScore: false },
        { week: 'tyrannical', keyLevel: 18, timed: false, points: 59, raisedScore: false }
      ],
      [{ week: 'fortified', keyLevel: 20, timed: true, points: 60, raisedScore: false }],
      undefined
    ]);
  });

  it('marks the key of each week that raised the score, also under a higher key of the other week', () => {
    const earlierBests = new Map([['nl', { fortified: nlFortified, tyrannical: run('nl', 16, '2026-10-21T19:00:00.000Z', [], 1250, 'tyrannical') }]]);
    const [nl] = bestRunCells(player, dungeons, { since: '2026-10-29T19:00:00Z', earlierBests: new Map() });
    const [later] = bestRunCells(
      { weekBests: new Map([['nl', { fortified: nlFortified, tyrannical: { ...nlTyrannical, completedAt: '2026-10-31T20:00:00.000Z' } }]]) },
      dungeons,
      { since: '2026-10-30T21:00:00Z', earlierBests }
    );

    expect(nl?.weeks.map(key => key.raisedScore)).toEqual([true, true]);
    expect(later?.raisedScore).toBe(false);
    expect(later?.weeks).toEqual([
      { week: 'fortified', keyLevel: 21, timed: true, points: 60.5, raisedScore: false },
      {
        week: 'tyrannical', keyLevel: 18, timed: false, points: 59, raisedScore: true,
        previousBest: { keyLevel: 16, timed: true, points: 58 }
      }
    ]);
  });
});

describe('toGuildRow', () => {
  const dungeons = [dungeon('nl'), dungeon('dht'), dungeon('cos')];
  const outlaws = { name: 'Outlaws', realm: 'Tauri' };
  const guildRuns = [
    { ...run('nl', 21, '2026-10-30T20:11:37.000Z', [], 1900), guild: outlaws },
    { ...run('dht', 19, '2026-10-30T17:41:00.000Z', [], 1250), guild: outlaws },
    { ...run('nl', 18, '2026-10-29T20:00:00.000Z', [], 1700, 'tyrannical'), guild: outlaws }
  ];
  const [ranked] = rankGuilds(guildRuns, dungeonTimers(dungeons));
  const context = {
    columns: dungeons,
    dungeons: new Map(dungeons.map(entry => [entry.id, entry])),
    color: (score: number) => (score > 100 ? 'orange' : 'white'),
    withMembers: new Set(['Outlaws|Tauri'])
  };

  it('shows the guild with its score, runs, best key in each dungeon and highest timed key', () => {
    const row = toGuildRow(ranked, 4, context);

    expect(row).toMatchObject({
      key: 'Outlaws|Tauri', rank: 4, name: 'Outlaws', realm: 'Tauri', score: ranked.score, color: 'orange', runs: 3, timedRuns: 2
    });
    expect(row.topKey).toEqual({ dungeon: dungeons[1], keyLevel: 19, upgrades: 2, clearTime: '00:20:50' });
    expect(row.bests.map(best => best && [best.keyLevel, best.timed])).toEqual([[21, false], [19, true], undefined]);
  });

  it('links to the guild page only when characters of the guild are on the leaderboard', () => {
    expect(toGuildRow(ranked, 1, context).link).toEqual(['/mythic-plus', 'guild', 'tauri', 'Outlaws']);
    expect(toGuildRow(ranked, 1, { ...context, withMembers: new Set<string>() }).link).toBeUndefined();
  });
});

describe('bestRunTitle', () => {
  it('names the dungeon and each week key, with what a raised key replaced', () => {
    const [nl, dht] = bestRunCells(
      { weekBests: new Map([['nl', { fortified: run('nl', 21, '2026-10-30T20:11:37.000Z'), tyrannical: run('nl', 18, '2026-10-31T20:00:00.000Z', [], 1900, 'tyrannical') }]]) },
      [dungeon('nl'), dungeon('dht')],
      { since: '2026-10-30T21:00:00Z', earlierBests: new Map() }
    );

    expect(bestRunTitle(nl)).toBe(
      'nl · Fortified +21 (60.5 points) · Tyrannical +18 over time (59 points), '
      + 'raised the score since the last scan, first Tyrannical key in this dungeon'
    );
    expect(bestRunTitle(dht)).toBe('');
  });
});

describe('keyLabel', () => {
  it('names the key level, whether it was over time, and the points it adds', () => {
    expect(keyLabel({ keyLevel: 21, timed: true, points: 60.5 })).toBe('+21 (60.5 points)');
    expect(keyLabel({ keyLevel: 18, timed: false, points: 59 })).toBe('+18 over time (59 points)');
  });
});

describe('scoreGains', () => {
  const since = '2026-10-30T17:43:31Z';
  const pretz = member('Pretz');
  const twin = member('Pretz', 'Tauri');
  const other = member('Chekic');
  const runs = [
    run('nl', 18, '2026-10-20T19:00:00.000Z', [pretz, other], 1500, 'tyrannical'),
    run('nl', 20, '2026-10-25T19:00:00.000Z', [pretz]),
    run('nl', 19, '2026-10-26T19:00:00.000Z', [pretz]),
    run('nl', 22, '2026-10-30T19:00:00.000Z', [pretz]),
    run('dht', 17, '2026-10-30T17:43:31.000Z', [pretz, twin]),
    run('dht', 19, '2026-10-22T19:00:00.000Z', [other])
  ];

  it('finds each gaining player\'s best run per dungeon and week from before the last scan', () => {
    const gains = scoreGains(runs, [pretz], since);

    expect([...gains.keys()]).toEqual(['Pretz|Evermoon']);
    const pretzGain = gains.get('Pretz|Evermoon');
    expect(pretzGain?.since).toBe(since);
    expect([...(pretzGain?.earlierBests ?? new Map())]
      .map(([id, best]) => [id, best.fortified?.keyLevel, best.tyrannical?.keyLevel])).toEqual([
      ['nl', 20, 18],
      ['dht', 17, undefined]
    ]);
  });

  it('keeps characters of the same name on different realms apart', () => {
    expect([...(scoreGains(runs, [twin], since).get('Pretz|Tauri')?.earlierBests.keys() ?? [])]).toEqual(['dht']);
  });

  it('finds nothing without a previous scan or a gaining player', () => {
    expect(scoreGains(runs, [pretz], undefined).size).toBe(0);
    expect(scoreGains(runs, [], since).size).toBe(0);
  });

  it('takes the earlier best keys only from the runs a filtered view counts', () => {
    const resto = { ...pretz, class: 11, spec: 'Restoration' };
    const specRuns = [
      run('nl', 21, '2026-10-25T19:00:00.000Z', [pretz]),
      run('nl', 16, '2026-10-26T19:00:00.000Z', [resto])
    ];
    const gains = scoreGains(specRuns, [pretz], since, member => member.spec === 'Restoration');

    expect(gains.get('Pretz|Evermoon')?.earlierBests.get('nl')?.fortified?.keyLevel).toBe(16);
  });
});

describe('viewScoreGain', () => {
  const earlierBests = new Map([
    ['nl', { fortified: run('nl', 17, '2026-10-21T19:00:00.000Z'), tyrannical: run('nl', 16, '2026-10-20T19:00:00.000Z', [], 1500, 'tyrannical') }]
  ]);

  it('is the score the view counts now minus the score its earlier best keys gave', () => {
    expect(viewScoreGain({ score: 130.5 }, { since: '2026-10-30T17:43:31Z', earlierBests })).toBe(14);
  });

  it('is nothing when the score did not go up or there is no earlier scan', () => {
    expect(viewScoreGain({ score: 115 }, { since: '2026-10-30T17:43:31Z', earlierBests })).toBeUndefined();
    expect(viewScoreGain({ score: 130.5 }, undefined)).toBeUndefined();
  });
});

describe('scoreGainMembers', () => {
  const players = ['Rose', 'Flat', 'Fell', 'Fresh'].map(name => ({ key: `${name}|Evermoon`, member: member(name) }));
  const changes = new Map([
    ['Rose|Evermoon', { score: 4.5 }],
    ['Flat|Evermoon', { score: 0 }],
    ['Fell|Evermoon', { score: -2 }]
  ]);

  it('checks only the rows whose overall score went up on the overall ranking', () => {
    expect(scoreGainMembers(players, changes, 'overall').map(entry => entry.name)).toEqual(['Rose']);
  });

  it('checks every character of the last scan on a filtered view, whose own score the keys explain', () => {
    expect(scoreGainMembers(players, changes, 'filtered').map(entry => entry.name)).toEqual(['Rose', 'Flat', 'Fell']);
  });

  it('checks no row where the keys are not shown', () => {
    expect(scoreGainMembers(players, changes, 'off')).toEqual([]);
  });
});

describe('run sorting', () => {
  it('names each order', () => {
    const labels = (reversed: boolean) =>
      (['rank', 'level', 'time', 'score', 'completed'] as const).map(key => runSortLabel({ key, reversed }));

    expect(labels(false)).toEqual(['Best rank first', 'Highest key first', 'Fastest first', 'Highest score first', 'Newest first']);
    expect(labels(true)).toEqual(['Worst rank first', 'Lowest key first', 'Slowest first', 'Lowest score first', 'Oldest first']);
  });

  it('reverses the column already sorted by, and starts another one best first', () => {
    expect(nextRunSort({ key: 'time', reversed: false }, 'time')).toEqual({ key: 'time', reversed: true });
    expect(nextRunSort({ key: 'time', reversed: true }, 'time')).toEqual({ key: 'time', reversed: false });
    expect(nextRunSort({ key: 'time', reversed: true }, 'level')).toEqual({ key: 'level', reversed: false });
  });
});
