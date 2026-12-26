import { describe, it, expect } from 'vitest';
import { scoreColor, scoreTiers } from '../../shared/score-quality';
import {
  runScoreColor,
  affixWeeks,
  bestOfWeeks,
  characterKey,
  createRunDecoder,
  currentAffixWeek,
  currentPlayers,
  exportedAt,
  formatKeyLevel,
  formatTimerDelta,
  hasScanChanges,
  invalidRunCount,
  keyPoints,
  MythicPlusDepartedEntry,
  MythicPlusDungeon,
  MythicPlusIndex,
  MythicPlusPlayerEntry,
  MythicPlusRun,
  MythicPlusRunEntry,
  MythicPlusScoreEntry,
  keystoneUpgrades,
  memberNameMatches,
  sharesTables,
  rankPlayers,
  rankPlayersBySpec,
  rankRuns,
  specChampions,
  runIncludesCharacter,
  runIncludesPlayer,
  seasonScoreColors,
  sortRoster,
  splitInvalidRuns,
  standingChanges,
  upgradeCutoffs,
  upgradeStars,
  weekIndexAt,
  WeekType
} from './mythic-plus';
import { CLASS_FILTER_OPTIONS, Role } from '../../game/wow';
import { NO_VALUE } from '../../shared/missing-value';
import { memberFilter } from './mythic-plus-leaderboard';

describe('upgradeStars', () => {
  it('draws one star per upgrade and none for a depleted key', () => {
    expect(upgradeStars(0)).toBe('');
    expect(upgradeStars(1)).toBe('★');
    expect(upgradeStars(2)).toBe('★★');
    expect(upgradeStars(3)).toBe('★★★');
  });
});

describe('CLASS_FILTER_OPTIONS', () => {
  it('lists All classes, then every class A to Z with its icon and colour', () => {
    expect(CLASS_FILTER_OPTIONS.map(option => option.label)).toEqual([
      'All classes', 'Death Knight', 'Demon Hunter', 'Druid', 'Hunter', 'Mage', 'Monk',
      'Paladin', 'Priest', 'Rogue', 'Shaman', 'Warlock', 'Warrior'
    ]);
    expect(CLASS_FILTER_OPTIONS[0].value).toBeUndefined();
    expect(CLASS_FILTER_OPTIONS.slice(1).every(option => typeof option.value === 'number' && option.icon && option.color)).toBe(true);
  });
});

describe('exportedAt', () => {
  it('reads the export time from the index', () => {
    expect(exportedAt({ generatedAt: '2026-10-07T09:30:15Z' })?.toISOString()).toBe('2026-10-07T09:30:15.000Z');
  });

  it('is undefined before the index loads, for older exports and for an invalid time', () => {
    expect(exportedAt(undefined)).toBeUndefined();
    expect(exportedAt({})).toBeUndefined();
    expect(exportedAt({ generatedAt: 'not a date' })).toBeUndefined();
  });
});

describe('currentAffixWeek', () => {
  const run = (completedAt: string, affixes: number[]) => ({ completedAt, affixes });
  const ms = (iso: string) => Date.parse(iso);

  it('takes the newest full affix set and starts the week after the last run of another week', () => {
    const week = currentAffixWeek([
      run('2026-09-29T20:00:00Z', [8, 3, 10]),
      run('2026-09-30T06:49:05Z', [8]),
      run('2026-09-30T07:40:57Z', [5, 4, 9]),
      run('2026-10-05T18:00:00Z', [5, 4, 9]),
      run('2026-10-05T19:00:00Z', [5])
    ]);

    expect(week).toEqual({ affixes: [5, 4, 9], since: ms('2026-09-30T06:49:05Z') + 1 });
  });

  it('places keys without affixes by time only', () => {
    const week = currentAffixWeek([
      run('2026-09-29T20:00:00Z', [8, 3, 10]),
      run('2026-09-30T05:00:00Z', []),
      run('2026-09-30T08:00:00Z', [5, 4, 9])
    ]);

    expect(week?.since).toBe(ms('2026-09-29T20:00:00Z') + 1);
  });

  it('covers the whole season while there has only been one week', () => {
    expect(currentAffixWeek([run('2026-09-16T12:00:00Z', [7, 1, 9])])?.since).toBe(1);
  });

  it('has no week until a run with all three affixes exists', () => {
    expect(currentAffixWeek([run('2026-09-16T12:00:00Z', [7])])).toBeUndefined();
    expect(currentAffixWeek([])).toBeUndefined();
  });
});

describe('affixWeeks', () => {
  const run = (local: [number, number, number, number], affixes: number[] = []) =>
    ({ completedAt: new Date(2026, local[0] - 1, local[1], local[2], local[3]).toISOString(), affixes });
  const runs = [
    run([9, 16, 14, 0], [7, 1, 9]),
    run([9, 22, 23, 0], [7]),
    run([9, 23, 8, 49]),
    run([9, 23, 9, 40], [8, 3, 10]),
    run([9, 29, 20, 0], [8, 3, 10]),
    run([9, 30, 8, 49], [8]),
    run([9, 30, 9, 40], [5, 4, 9]),
    run([10, 5, 19, 59], [5, 4, 9])
  ];

  it('splits the season where the affix set changes and starts each week after the last contradicting run', () => {
    const weeks = affixWeeks(runs);
    expect(weeks.map(week => week.affixes)).toEqual([[7, 1, 9], [8, 3, 10], [5, 4, 9]]);
    expect(weeks[0].since).toBe(0);
    expect(weeks[1].since).toBe(Date.parse(runs[1].completedAt) + 1);
    expect(weeks[2].since).toBe(Date.parse(runs[5].completedAt) + 1);
    expect(weeks[1].until).toBe(weeks[2].since);
    expect(weeks[2].until).toBeUndefined();
  });

  it('ends on the same week as currentAffixWeek', () => {
    const weeks = affixWeeks(runs);
    expect(weeks[weeks.length - 1]).toEqual(currentAffixWeek(runs));
  });

  it('places keys without affixes by time', () => {
    const weeks = affixWeeks(runs);
    expect(weekIndexAt(weeks, Date.parse(runs[2].completedAt))).toBe(1);
    expect(weekIndexAt(weeks, Date.parse(runs[1].completedAt))).toBe(0);
  });

  it('has no weeks without a run carrying all three affixes', () => {
    expect(affixWeeks([run([9, 16, 14, 0])])).toEqual([]);
  });
});

describe('keyPoints', () => {
  it('is half the key score, rounded half up to a tenth', () => {
    expect([202.7, 192.5, 201.2, 186.4, 185.7, 168.8, 150, 0].map(keyPoints))
      .toEqual([101.4, 96.3, 100.6, 93.2, 92.9, 84.4, 75, 0]);
  });
});

describe('keystoneUpgrades', () => {
  it('awards +3, +2 and +1 at the 60% / 80% / 100% cutoffs', () => {
    expect(keystoneUpgrades(1080, 1800)).toBe(3);
    expect(keystoneUpgrades(1081, 1800)).toBe(2);
    expect(keystoneUpgrades(1440, 1800)).toBe(2);
    expect(keystoneUpgrades(1441, 1800)).toBe(1);
    expect(keystoneUpgrades(1800, 1800)).toBe(1);
  });

  it('treats over-time and invalid runs as depleted', () => {
    expect(keystoneUpgrades(1801, 1800)).toBe(0);
    expect(keystoneUpgrades(0, 1800)).toBe(0);
    expect(keystoneUpgrades(1200, 0)).toBe(0);
  });
});

describe('upgradeCutoffs', () => {
  it('converts the cutoffs to seconds for a timer', () => {
    expect(upgradeCutoffs(2100)).toEqual([
      { upgrades: 3, percent: 60, seconds: 1260 },
      { upgrades: 2, percent: 80, seconds: 1680 },
      { upgrades: 1, percent: 100, seconds: 2100 }
    ]);
  });
});

const emptyIndex: MythicPlusIndex = {
  version: 2,
  season: { id: 'legion-s1', name: 'Legion Season 1', raid: 'Emerald Nightmare', startDate: '2026-09-16' },
  dungeons: [],
  affixes: [],
  specs: [],
  players: []
};

const scanIndex = (rows: Array<[name: string, score: MythicPlusScoreEntry]>, departed: MythicPlusDepartedEntry[] = []): MythicPlusIndex => ({
  ...emptyIndex,
  previousGeneratedAt: '2026-10-07T09:30:00Z',
  players: rows.map(([name]) => [name, 'Evermoon', '', 11, 4, 0]),
  scores: rows.map(([, score]) => score),
  departed
});

describe('hasScanChanges', () => {
  const index = scanIndex([['Exkeito', [196, 1500000, 4.5, 0]]]);

  it('needs an earlier scan and a score entry for every player', () => {
    expect(hasScanChanges(index)).toBe(true);
    expect(hasScanChanges({ ...index, previousGeneratedAt: undefined })).toBe(false);
    expect(hasScanChanges({ ...index, scores: [] })).toBe(false);
    expect(hasScanChanges(undefined)).toBe(false);
  });
});

describe('standingChanges', () => {
  const key = (name: string) => `${name}|Evermoon`;

  it('ranks both scans by score, sharing a place on the same score whatever the total time', () => {
    const changes = standingChanges(scanIndex([
      ['Alpha', [300, 5000000, 50, 1000]],
      ['Beta', [280, 5000000, 0, 0]],
      ['Gamma', [280, 5000000, 0, 0]],
      ['Delta', [280, 5100000, 0, 0]]
    ]));

    expect(changes.get(key('Alpha'))).toEqual({ score: 50, rank: 3, previousRank: 4 });
    expect(changes.get(key('Beta'))).toEqual({ score: 0, rank: -1, previousRank: 1 });
    expect(changes.get(key('Gamma'))).toEqual({ score: 0, rank: -1, previousRank: 1 });
    expect(changes.get(key('Delta'))).toEqual({ score: 0, rank: -1, previousRank: 1 });
  });

  it('counts the players who left since the previous scan in its places', () => {
    const changes = standingChanges(scanIndex(
      [['Alpha', [300, 5000000, 0, 0]], ['Beta', []], ['Gamma', []]],
      [[1, 400, 5000000], [2, 350, 4900000]]
    ));

    expect(changes.get(key('Alpha'))).toEqual({ score: 0, rank: 2, previousRank: 3 });
    expect(changes.has(key('Beta'))).toBe(false);
  });

  it('has no change for a player new since the previous scan', () => {
    const changes = standingChanges(scanIndex([['Alpha', [300, 5000000, 0, 0]], ['Beta', [400, 5000000]]]));

    expect(changes.get(key('Alpha'))).toEqual({ score: 0, rank: -1, previousRank: 1 });
    expect(changes.has(key('Beta'))).toBe(false);
  });

  it('recovers the previous score exactly from the score change', () => {
    const changes = standingChanges(scanIndex([['Alpha', [1100.1, 5000000, 0.2, 0]], ['Beta', [1099.9, 5000000, 0, 0]]]));

    expect(changes.get(key('Alpha'))?.previousRank).toBe(1);
    expect(changes.get(key('Beta'))?.previousRank).toBe(1);
  });

  it('is empty without a complete previous scan', () => {
    const index = scanIndex([['Alpha', [300, 5000000, 0, 0]]]);

    expect(standingChanges({ ...index, previousGeneratedAt: undefined }).size).toBe(0);
    expect(standingChanges({ ...index, scores: [] }).size).toBe(0);
    expect(standingChanges(undefined).size).toBe(0);
  });
});

describe('currentPlayers', () => {
  const alpha: MythicPlusPlayerEntry = ['Alpha', 'Evermoon', '', 6, 1, 0];
  const beta: MythicPlusPlayerEntry = ['Beta', 'Tauri', '', 6, 1, 0];
  const gamma: MythicPlusPlayerEntry = ['Gamma', 'WoD', '', 6, 1, 0];

  it('lists the players with a score in this scan, leaving out the rows kept for those who left', () => {
    expect(currentPlayers({ players: [alpha, beta, gamma], scores: [[100, 1000], [], [90, 2000, 0, 0]] })).toEqual([alpha, gamma]);
    expect(currentPlayers({ players: [alpha] })).toEqual([alpha]);
    expect(currentPlayers(undefined)).toEqual([]);
  });
});

describe('formatKeyLevel', () => {
  it('writes a key level with its plus', () => {
    expect(formatKeyLevel(17)).toBe('+17');
  });

  it('writes the missing value sign, without a plus, when there is no key', () => {
    expect(formatKeyLevel(0)).toBe(NO_VALUE);
    expect(formatKeyLevel(undefined)).toBe(NO_VALUE);
  });
});

describe('formatTimerDelta', () => {
  it('signs the distance from the timer', () => {
    expect(formatTimerDelta(1747, 2100)).toBe('-5:53');
    expect(formatTimerDelta(2230, 2100)).toBe('+2:10');
    expect(formatTimerDelta(2100, 2100)).toBe('0:00');
  });
});

describe('rankRuns', () => {
  it('orders by score, breaking ties with the faster clear', () => {
    const runs = [
      { id: 'a', score: 150, clearTimeSeconds: 1500 },
      { id: 'b', score: 180, clearTimeSeconds: 1900 },
      { id: 'c', score: 150, clearTimeSeconds: 1400 }
    ];

    expect(rankRuns(runs).map(run => run.id)).toEqual(['b', 'c', 'a']);
    expect(runs.map(run => run.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('runIncludesPlayer', () => {
  const run = { roster: [{ name: 'Björñ' }, { name: 'Llýnch' }, { name: 'Exa' }] };

  it('matches partial names ignoring case and accents', () => {
    expect(runIncludesPlayer(run, 'bjorn')).toBe(true);
    expect(runIncludesPlayer(run, 'LLYN')).toBe(true);
    expect(runIncludesPlayer(run, '  exa ')).toBe(true);
  });

  it('matches everything for an empty query and nothing for a stranger', () => {
    expect(runIncludesPlayer(run, '')).toBe(true);
    expect(runIncludesPlayer(run, 'Pretz')).toBe(false);
  });
});

describe('runIncludesCharacter', () => {
  const member = (name: string, realm = 'Tauri') =>
    ({ name, realm, class: 4, race: 1, gender: 0, spec: 'Outlaw', role: 'dps' as const });
  const run = (id: string, ...roster: ReturnType<typeof member>[]) =>
    ({ id, dungeon: 'hov', keyLevel: 10, clearTimeSeconds: 1500, score: 150, completedAt: '', affixes: [], week: 'fortified' as const, roster });

  const runs = [
    run('nap', member('Nap'), member('Exa')),
    run('napim', member('Napim')),
    run('anapiel', member('Anapiel'), member('Exa')),
    run('other-realm', member('Nap', 'Evermoon')),
    run('both', member('Napim'), member('Nap'))
  ];

  it('keeps only runs of the clicked character, not of similar names or another realm', () => {
    const nap = rankPlayers(runs).find(player => player.member.name === 'Nap' && player.member.realm === 'Tauri');
    expect(nap?.key).toBe(characterKey(member('Nap')));

    const shown = runs.filter(candidate => runIncludesCharacter(candidate, nap!.key)).map(candidate => candidate.id);
    expect(shown).toEqual(['nap', 'both']);
  });

  it('leaves the typed search matching partial names', () => {
    expect(runs.filter(candidate => runIncludesPlayer(candidate, 'nap')).map(candidate => candidate.id))
      .toEqual(['nap', 'napim', 'anapiel', 'other-realm', 'both']);
  });
});

describe('sortRoster', () => {
  it('puts the tank and healer first and keeps DPS order', () => {
    const roster = [
      { name: 'A', role: 'dps' as const },
      { name: 'H', role: 'healer' as const },
      { name: 'B', role: 'dps' as const },
      { name: 'T', role: 'tank' as const }
    ];

    expect(sortRoster(roster).map(member => member.name)).toEqual(['T', 'H', 'A', 'B']);
  });
});

describe('createRunDecoder', () => {
  const index = {
    players: [
      ['Pashao', 'Evermoon', 'Хранители Вечности', 12, 4, 1],
      ['Swag', 'Tauri', '', 3, 22, 0]
    ] as Array<[string, string, string, number, number, number]>,
    specs: [
      { class: 3, name: 'Marksmanship', role: 'dps' as const },
      { class: 12, name: 'Vengeance', role: 'tank' as const }
    ]
  };

  it('expands a dungeon file into runs ranked in file order', () => {
    const decode = createRunDecoder(index);
    const [run] = decode({
      version: 1,
      dungeon: 'hov',
      runs: [[16, 1715363, 1790520370, 174.6, [8, 3, 10], [[0, 1], [1, 0]]]]
    });

    expect(run).toEqual({
      id: 'hov-1',
      dungeon: 'hov',
      keyLevel: 16,
      clearTimeSeconds: 1715.363,
      score: 174.6,
      completedAt: '2026-09-27T14:46:10.000Z',
      affixes: [8, 3, 10],
      week: 'fortified',
      roster: [
        { name: 'Pashao', realm: 'Evermoon', guild: 'Хранители Вечности', class: 12, race: 4, gender: 1, spec: 'Vengeance', role: 'tank' },
        { name: 'Swag', realm: 'Tauri', guild: undefined, class: 3, race: 22, gender: 0, spec: 'Marksmanship', role: 'dps', range: 'ranged' }
      ]
    });
  });

  it('gives each run its week: its own Fortified or Tyrannical affix, else the week its dungeon played it in', () => {
    const unix = (iso: string) => Date.parse(iso) / 1000;
    const runs = createRunDecoder(index)({
      version: 2,
      dungeon: 'hov',
      runs: [
        [12, 1, unix('2026-09-22T20:00:00Z'), 140, [7, 1, 9], [[0, 1]]],
        [12, 1, unix('2026-09-23T09:40:00Z'), 140, [8, 3, 10], [[0, 1]]],
        [3, 1, unix('2026-09-24T09:00:00Z'), 70, [], [[0, 1]]],
        [5, 1, unix('2026-09-22T21:00:00Z'), 90, [7], [[0, 1]]]
      ]
    });

    expect(runs.map(run => run.week)).toEqual(['tyrannical', 'fortified', 'fortified', 'tyrannical']);
  });

  it('counts every key as Fortified while no key of its dungeon shows the week', () => {
    const runs = createRunDecoder(index)({ version: 2, dungeon: 'eoa', runs: [[3, 1, 0, 70, [], [[0, 1]]], [9, 1, 1, 120, [7, 1], [[0, 1]]]] });

    expect(runs.map(run => run.week)).toEqual(['fortified', 'fortified']);
  });

  it('shares one member object across runs and files, and skips unknown references', () => {
    const decode = createRunDecoder(index);
    const [first] = decode({ version: 1, dungeon: 'hov', runs: [[10, 1, 0, 100, [], [[0, 1], [9, 0], [1, 7]]]] });
    const [second] = decode({ version: 1, dungeon: 'eoa', runs: [[11, 1, 0, 110, [], [[0, 1]]]] });

    expect(first.roster).toHaveLength(1);
    expect(second.roster[0]).toBe(first.roster[0]);
  });

  it('carries the reason an invalid run does not count, numbering it with the rest of the file', () => {
    const reason = 'Black Rook Hold +17 or higher with a Death Knight, before the 9 November fixes';
    const [invalid, valid] = createRunDecoder(index)({
      version: 2,
      dungeon: 'brh',
      runs: [[18, 1, 0, 200, [], [[0, 1]], reason], [10, 1, 0, 100, [], [[0, 1]]]]
    });

    expect([invalid.id, invalid.invalid]).toEqual(['brh-1', reason]);
    expect(valid.id).toBe('brh-2');
    expect('invalid' in valid).toBe(false);
  });

  it('gives a format 3 run the guild the armory credits it to, one shared object per guild', () => {
    const reason = '+17 or higher with a Brewmaster Monk, before the 9 November fixes';
    const runs = createRunDecoder({ ...index, guilds: [['Outlaws', 'Tauri'], ['Miracle', 'Evermoon']] })({
      version: 3,
      dungeon: 'eoa',
      runs: [
        [18, 1, 0, 200, [], [[0, 1]], 0, reason],
        [17, 1, 0, 190, [], [[0, 1]], null, reason],
        [15, 1, 0, 170, [], [[0, 1]], 1],
        [14, 1, 0, 160, [], [[0, 1]]],
        [13, 1, 0, 150, [], [[0, 1]], 0]
      ]
    });

    expect(runs.map(run => run.guild)).toEqual([
      { name: 'Outlaws', realm: 'Tauri' },
      undefined,
      { name: 'Miracle', realm: 'Evermoon' },
      undefined,
      { name: 'Outlaws', realm: 'Tauri' }
    ]);
    expect(runs[4].guild).toBe(runs[0].guild);
    expect(runs.map(run => run.invalid)).toEqual([reason, reason, undefined, undefined, undefined]);
    expect('guild' in runs[3]).toBe(false);
  });
});

describe('splitInvalidRuns', () => {
  const run = (id: string, invalid?: string) =>
    ({ id, ...(invalid ? { invalid } : {}) }) as MythicPlusRun;

  it('keeps the runs that count in their order and sets the invalid ones aside', () => {
    const { runs, invalidRuns } = splitInvalidRuns([run('a'), run('b', 'Court of Stars +17 or higher'), run('c')]);

    expect(runs.map(entry => entry.id)).toEqual(['a', 'c']);
    expect(invalidRuns.map(entry => entry.id)).toEqual(['b']);
  });
});

describe('invalidRunCount', () => {
  it('adds up the invalid runs of every dungeon, none for an index without them', () => {
    const dungeon = (invalidRunCount?: number) => ({ id: 'x', ...(invalidRunCount ? { invalidRunCount } : {}) }) as MythicPlusDungeon;

    expect(invalidRunCount({ dungeons: [dungeon(3), dungeon(), dungeon(2)] })).toBe(5);
    expect(invalidRunCount({ dungeons: [dungeon()] })).toBe(0);
    expect(invalidRunCount(undefined)).toBe(0);
  });
});

describe('sharesTables', () => {
  const player: MythicPlusPlayerEntry = ['Alpha', 'Evermoon', '', 6, 1, 0];
  const index = { tables: 'aaa', players: [player, player], specs: [{ class: 6, name: 'Blood', role: 'tank' as const }] };
  const file = (tables: string, roster: Array<[number, number]>) => ({ tables, runs: [[10, 1500000, 0, 100, [], roster] as MythicPlusRunEntry] });

  it('matches a dungeon file to an index of the same tables that holds every player and spec it names', () => {
    expect(sharesTables(index, file('aaa', [[1, 0]]))).toBe(true);
    expect(sharesTables({ ...index, players: [player, player, player] }, file('aaa', [[1, 0]]))).toBe(true);
    expect(sharesTables(index, file('aaa', [[2, 0]]))).toBe(false);
    expect(sharesTables(index, file('aaa', [[0, 1]]))).toBe(false);
    expect(sharesTables(index, file('bbb', [[0, 0]]))).toBe(false);
    expect(sharesTables({ ...index, tables: undefined }, file('bbb', [[0, 0]]))).toBe(false);
  });

  it('needs the index to hold every guild a format 3 file names', () => {
    const withGuilds = { ...index, guilds: [['Outlaws', 'Tauri']] as Array<[string, string]> };
    const credited = (guild: number | null) =>
      ({ tables: 'aaa', runs: [[10, 1500000, 0, 100, [], [[0, 0]], guild, 'reason'] as MythicPlusRunEntry] });

    expect(sharesTables(withGuilds, credited(0))).toBe(true);
    expect(sharesTables(withGuilds, credited(null))).toBe(true);
    expect(sharesTables(withGuilds, credited(1))).toBe(false);
    expect(sharesTables(index, credited(0))).toBe(false);
    expect(sharesTables(index, { tables: 'aaa', runs: [[10, 1500000, 0, 100, [], [[0, 0]], 'reason']] })).toBe(true);
  });
});

describe('rankPlayers', () => {
  const member = (name: string, spec = 'Blood') =>
    ({ name, realm: 'Evermoon', class: 6, race: 1, gender: 0, spec, role: 'tank' as const });
  const run = (id: string, dungeon: string, score: number, roster: ReturnType<typeof member>[], clearTimeSeconds = 1500,
    week: WeekType = 'fortified') =>
    ({ id, dungeon, keyLevel: 10, clearTimeSeconds, score, completedAt: '', affixes: [], week, roster });

  it('adds half the best Fortified and half the best Tyrannical key of each dungeon, so farming one week counts once', () => {
    const tank = member('Pretz');
    const [pretz] = rankPlayers([
      run('a', 'hov', 150, [tank], 1500),
      run('b', 'hov', 170.1, [tank], 1600),
      run('c', 'hov', 140.3, [tank], 1700, 'tyrannical'),
      run('d', 'eoa', 160.2, [tank], 1800, 'tyrannical')
    ]);

    expect(pretz.score).toBe(235.4);
    expect(pretz.totalTime).toBe(1600 + 1700 + 1800);
    expect([...pretz.weekBests].map(([dungeon, bests]) => [dungeon, bests.fortified?.id, bests.tyrannical?.id]))
      .toEqual([['hov', 'b', 'c'], ['eoa', undefined, 'd']]);
  });

  it('finds the best key of either week, the faster one of two equal scores', () => {
    const fast = run('a', 'hov', 150, [], 1400, 'tyrannical');
    const slow = run('b', 'hov', 150, [], 1500);

    expect(bestOfWeeks({ fortified: slow, tyrannical: fast })).toBe(fast);
    expect(bestOfWeeks({ fortified: run('c', 'hov', 150.1, []), tyrannical: fast })?.id).toBe('c');
    expect(bestOfWeeks({ tyrannical: fast })).toBe(fast);
    expect(bestOfWeeks({})).toBeUndefined();
  });

  it('gives the same key in both weeks its whole score', () => {
    const tank = member('Pretz');
    const [pretz] = rankPlayers([run('a', 'hov', 150, [tank]), run('b', 'hov', 150, [tank], 1500, 'tyrannical')]);

    expect(pretz.score).toBe(150);
  });

  it('scores the scoring page example', () => {
    const me = member('Pretz');
    const [pretz] = rankPlayers([
      run('a', 'brh', 202.7, [me], 1837),
      run('b', 'brh', 192.5, [me], 2339, 'tyrannical'),
      run('c', 'cos', 201.2, [me], 1623),
      run('d', 'eoa', 186.4, [me], 1860),
      run('e', 'eoa', 185.7, [me], 1980, 'tyrannical'),
      run('f', 'mos', 168.8, [me], 1530, 'tyrannical')
    ]);

    expect(pretz.score).toBe(568.8);
  });

  it('ranks by score, then name, and counts every spec of a character as one player', () => {
    const ranked = rankPlayers([
      run('a', 'hov', 180, [member('Pashao', 'Vengeance'), member('Bea')]),
      run('b', 'eoa', 190, [member('Pashao', 'Havoc')]),
      run('c', 'hov', 180, [member('Abe')])
    ]);

    expect(ranked.map(player => [player.member.name, player.score])).toEqual([
      ['Pashao', 185], ['Abe', 90], ['Bea', 90]
    ]);
    expect(ranked[0].member.spec).toBe('Havoc');
    expect(ranked[0].primarySpec).toBe('Havoc');
  });

  it('identifies the spec a character played in the most runs', () => {
    const [pashao] = rankPlayers([
      run('a', 'hov', 180, [member('Pashao', 'Vengeance')]),
      run('b', 'eoa', 210, [member('Pashao', 'Havoc')]),
      run('c', 'brh', 170, [member('Pashao', 'Vengeance')])
    ]);

    expect(pashao.member.spec).toBe('Havoc');
    expect(pashao.primarySpec).toBe('Vengeance');
  });

  it('scores a spec filter on the runs played as that spec only', () => {
    const ranked = rankPlayers([
      run('a', 'hov', 180, [member('Pashao', 'Vengeance'), member('Bea')]),
      run('b', 'eoa', 190, [member('Pashao', 'Havoc')])
    ], candidate => candidate.spec === 'Vengeance');

    expect(ranked.map(player => [player.member.name, player.score])).toEqual([['Pashao', 90]]);
  });
});

describe('rankPlayersBySpec', () => {
  const member = (name: string, classId: number, spec: string, role: Role) =>
    ({ name, realm: 'Evermoon', class: classId, race: 1, gender: 0, spec, role });
  const run = (id: string, dungeon: string, score: number, roster: ReturnType<typeof member>[], clearTimeSeconds = 1500) =>
    ({ id, dungeon, keyLevel: 10, clearTimeSeconds, score, completedAt: '', affixes: [], week: 'fortified' as const, roster });

  const runs = [
    run('a', 'hov', 180, [member('Pashao', 12, 'Vengeance', 'tank'), member('Leaf', 11, 'Restoration', 'healer')]),
    run('b', 'eoa', 190.4, [member('Pashao', 12, 'Havoc', 'dps'), member('Leaf', 11, 'Restoration', 'healer')], 1600),
    run('c', 'hov', 175, [member('Bea', 12, 'Vengeance', 'tank'), member('Odd', 6, 'Havoc', 'dps')], 1400),
    run('d', 'eoa', 160, [member('Pashao', 12, 'Vengeance', 'tank'), member('Bea', 12, 'Vengeance', 'tank')])
  ];

  it('ranks each spec as the leaderboard does with that class and spec picked', () => {
    const bySpec = rankPlayersBySpec(runs);

    expect([...bySpec].map(([spec, ranked]) => [spec.spec, ranked.map(player => [player.member.name, player.score])])).toEqual([
      ['Vengeance', [['Pashao', 170], ['Bea', 167.5]]],
      ['Restoration', [['Leaf', 185.2]]],
      ['Havoc', [['Pashao', 95.2]]]
    ]);
    for (const [spec, ranked] of bySpec) {
      expect(ranked).toEqual(rankPlayers(runs, memberFilter({ classId: spec.classId, spec: spec.spec })));
    }
  });

  it('leaves out a spec its class does not have', () => {
    expect([...rankPlayersBySpec(runs).values()].flat().map(player => player.member.name)).not.toContain('Odd');
  });
});

describe('specChampions', () => {
  const member = (name: string, classId: number, spec: string, role: Role) =>
    ({ name, realm: 'Evermoon', class: classId, race: 1, gender: 0, spec, role });
  const run = (id: string, dungeon: string, score: number, roster: ReturnType<typeof member>[], clearTimeSeconds = 1500) =>
    ({ id, dungeon, keyLevel: 10, clearTimeSeconds, score, completedAt: '', affixes: [], week: 'fortified' as const, roster });

  it("names each played spec's first place, in the game's spec order", () => {
    const runs = [
      run('a', 'hov', 180, [member('Pashao', 12, 'Vengeance', 'tank'), member('Leaf', 11, 'Restoration', 'healer')]),
      run('b', 'eoa', 190.4, [member('Pashao', 12, 'Havoc', 'dps'), member('Bark', 11, 'Restoration', 'healer')]),
      run('c', 'hov', 175, [member('Bea', 12, 'Vengeance', 'tank')])
    ];

    expect(specChampions(runs).map(({ spec, champions }) => [spec.id, champions.map(player => [player.member.name, player.score])])).toEqual([
      [105, [['Bark', 95.2]]],
      [577, [['Pashao', 95.2]]],
      [581, [['Pashao', 90]]]
    ]);
  });

  it('names everyone who shares the first place: the same score, whatever the total time', () => {
    const runs = [
      run('a', 'hov', 180, [member('Bea', 12, 'Vengeance', 'tank')]),
      run('b', 'hov', 180, [member('Ace', 12, 'Vengeance', 'tank')]),
      run('c', 'hov', 180, [member('Slow', 12, 'Vengeance', 'tank')], 1600),
      run('d', 'hov', 179.8, [member('Next', 12, 'Vengeance', 'tank')])
    ];

    expect(specChampions(runs)[0].champions.map(player => player.member.name)).toEqual(['Ace', 'Bea', 'Slow']);
  });

  it('names no spec nobody played', () => {
    expect(specChampions([])).toEqual([]);
  });
});

describe('memberNameMatches', () => {
  it('matches like the run search', () => {
    expect(memberNameMatches({ name: 'Björñ' }, 'bjorn')).toBe(true);
    expect(memberNameMatches({ name: 'Björñ' }, '')).toBe(true);
    expect(memberNameMatches({ name: 'Björñ' }, 'pretz')).toBe(false);
  });
});

describe('score colours', () => {
  const scores = Array.from({ length: 2000 }, (_, i) => 2000 - i);
  const tiers = scoreTiers(scores);

  it('colours one run as if every dungeon had it', () => {
    expect(runScoreColor(220, { tiers, dungeons: 9 })).toBe(scoreColor(1980, tiers));
  });

  it('places the season stops among the players of this scan only', () => {
    const entries: MythicPlusScoreEntry[] = [...scores.map((score): MythicPlusScoreEntry => [score, 1000]), [], []];
    const index = { ...emptyIndex, scores: entries };

    expect(seasonScoreColors(index).tiers).toEqual(tiers);
  });
});
