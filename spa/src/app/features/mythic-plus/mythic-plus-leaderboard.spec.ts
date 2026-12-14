import { describe, expect, it } from 'vitest';
import { MythicPlusDungeon, MythicPlusIndex, MythicPlusMember, MythicPlusRun } from './mythic-plus';
import {
  emptyLeaderboardMessage,
  filterRuns,
  fitFiltersToRole,
  memberFilter,
  parseGuildOrder,
  parseLeaderboardView,
  parseWeekFilter,
  rankRunsOfWeek,
  realmFilterOptions,
  runsInScope
} from './mythic-plus-leaderboard';

function member(name: string, overrides: Partial<MythicPlusMember> = {}): MythicPlusMember {
  return { name, realm: 'Evermoon', class: 10, race: 1, gender: 0, spec: 'Windwalker', role: 'dps', ...overrides };
}

function run(id: string, dungeon: string, score: number, completedAt: string, roster: MythicPlusMember[] = []): MythicPlusRun {
  return { id, dungeon, keyLevel: 15, clearTimeSeconds: 1500, score, completedAt, affixes: [], week: 'fortified', roster };
}

function dungeon(id: string, name: string): MythicPlusDungeon {
  return { id, challengeId: 0, shortName: id.toUpperCase(), name, timerSeconds: 1800, icon: '', runCount: 0, bestScore: 0 };
}

const cos = dungeon('cos', 'Court of Stars');
const brh = dungeon('brh', 'Black Rook Hold');

describe('realmFilterOptions', () => {
  it('lists the realms with the most players first, by their URL slug', () => {
    expect(realmFilterOptions([
      ['A', 'Tauri', '', 1, 1, 0],
      ['B', 'Evermoon', '', 1, 1, 0],
      ['C', 'Evermoon', '', 1, 1, 0]
    ])).toEqual([
      { value: undefined, label: 'All realms' },
      { value: 'evermoon', label: 'Evermoon' },
      { value: 'tauri', label: 'Tauri' }
    ]);
  });

  it('counts guilds the same way', () => {
    expect(realmFilterOptions([['Outlaws', 'Tauri'], ['Miracle', 'Tauri'], ['Outlaws', 'Evermoon']])).toEqual([
      { value: undefined, label: 'All realms' },
      { value: 'tauri', label: 'Tauri' },
      { value: 'evermoon', label: 'Evermoon' }
    ]);
  });
});

describe('memberFilter', () => {
  it('keeps every member when nothing is picked', () => {
    expect(memberFilter({})).toBeUndefined();
  });

  it('matches realm, class, spec and role together, and a spec only within its class', () => {
    const include = memberFilter({ realm: 'evermoon', classId: 10, spec: 'Brewmaster', role: 'tank' });
    expect(include?.(member('Pretz', { spec: 'Brewmaster', role: 'tank' }))).toBe(true);
    expect(include?.(member('Pretz', { spec: 'Brewmaster', role: 'tank', realm: 'Tauri' }))).toBe(false);
    expect(include?.(member('Maja', { role: 'tank' }))).toBe(false);
    expect(memberFilter({ spec: 'Brewmaster' })).toBeUndefined();
  });

  it('matches melee and ranged on the spec the member played', () => {
    const windwalker = member('Pretz', { range: 'melee' });
    const fire = member('Maja', { class: 8, spec: 'Fire', range: 'ranged' });
    const brewmaster = member('Brew', { spec: 'Brewmaster', role: 'tank' });
    const matches = (role: 'melee' | 'ranged' | 'dps') =>
      [windwalker, fire, brewmaster].map(entry => memberFilter({ role })?.(entry));

    expect(matches('melee')).toEqual([true, false, false]);
    expect(matches('ranged')).toEqual([false, true, false]);
    expect(matches('dps')).toEqual([true, true, false]);
  });
});

describe('runsInScope', () => {
  const loaded = new Map([
    ['cos', [run('a', 'cos', 150, '2026-10-01T20:00:00Z'), run('b', 'cos', 180, '2026-10-20T20:00:00Z')]],
    ['brh', [run('c', 'brh', 170, '2026-10-21T20:00:00Z')]]
  ]);

  it('ranks one dungeon as soon as its file is in', () => {
    expect(runsInScope(loaded, [cos, brh], cos, undefined)?.map(entry => entry.id)).toEqual(['b', 'a']);
  });

  it('waits for every dungeon before ranking them all', () => {
    expect(runsInScope(new Map([['cos', []]]), [cos, brh], undefined, undefined)).toBeUndefined();
    expect(runsInScope(loaded, [cos, brh], undefined, undefined)?.map(entry => entry.id)).toEqual(['b', 'c', 'a']);
  });

  it('keeps only the runs since the start of the week', () => {
    const since = Date.parse('2026-10-19T00:00:00Z');
    expect(runsInScope(loaded, [cos, brh], undefined, since)?.map(entry => entry.id)).toEqual(['b', 'c']);
  });
});

describe('rankRunsOfWeek', () => {
  const runs = [
    { ...run('a', 'cos', 200, '2026-10-01T20:00:00Z'), week: 'fortified' as const },
    { ...run('b', 'cos', 190, '2026-10-08T20:00:00Z'), week: 'tyrannical' as const },
    { ...run('c', 'brh', 180, '2026-10-02T20:00:00Z'), week: 'fortified' as const },
    { ...run('d', 'cos', 170, '2026-10-09T20:00:00Z'), week: 'tyrannical' as const }
  ];
  const ladder = (week?: 'fortified' | 'tyrannical') =>
    rankRunsOfWeek(runs, week).map(entry => [entry.rank, entry.run.id]);

  it('ranks every run without a week type picked', () => {
    expect(ladder()).toEqual([[1, 'a'], [2, 'b'], [3, 'c'], [4, 'd']]);
  });

  it('ranks the runs of the picked week type on their own, from 1', () => {
    expect(ladder('tyrannical')).toEqual([[1, 'b'], [2, 'd']]);
    expect(ladder('fortified')).toEqual([[1, 'a'], [2, 'c']]);
  });
});

describe('parseWeekFilter', () => {
  it('reads Fortified and Tyrannical from the address bar, and every week from anything else', () => {
    expect(['fortified', 'tyrannical', 'Tyrannical', 'week', '', null].map(parseWeekFilter))
      .toEqual(['fortified', 'tyrannical', undefined, undefined, undefined, undefined]);
  });
});

describe('filterRuns', () => {
  const ranked = [
    { run: run('a', 'cos', 180, '2026-10-01T20:00:00Z', [member('Exa')]), rank: 1 },
    { run: run('b', 'cos', 170, '2026-10-20T20:00:00Z', [member('Sósa')]), rank: 2 },
    { run: run('c', 'cos', 160, '2026-10-20T20:00:00Z', [member('Exa', { realm: 'Tauri' })]), rank: 3 }
  ];

  it('picks out a character exactly, or searches names ignoring accents', () => {
    expect(filterRuns(ranked, 'Exa|Evermoon', 'sosa', 'best').map(entry => entry.rank)).toEqual([1]);
    expect(filterRuns(ranked, undefined, 'sosa', 'best').map(entry => entry.rank)).toEqual([2]);
    expect(filterRuns(ranked, undefined, '  ', 'best')).toBe(ranked);
  });

  it('orders by finish time for the latest runs, keeping rank order on a tie', () => {
    expect(filterRuns(ranked, undefined, '', 'latest').map(entry => entry.rank)).toEqual([2, 3, 1]);
  });
});

describe('fitFiltersToRole', () => {
  it('keeps the class and spec without a role, or when they fit it', () => {
    expect(fitFiltersToRole(undefined, { classId: 11, spec: 'Feral' })).toEqual({ classId: 11, spec: 'Feral' });
    expect(fitFiltersToRole('melee', { classId: 11, spec: 'Feral' })).toEqual({ classId: 11, spec: 'Feral' });
    expect(fitFiltersToRole('dps', { classId: 11 })).toEqual({ classId: 11, spec: undefined });
  });

  it('clears a class without a spec of the role', () => {
    expect(fitFiltersToRole('tank', { classId: 8, spec: 'Fire' })).toEqual({ classId: undefined, spec: undefined });
  });

  it("picks the class's only spec of the role, and drops a spec of another role", () => {
    expect(fitFiltersToRole('tank', { classId: 2 })).toEqual({ classId: 2, spec: 'Protection' });
    expect(fitFiltersToRole('ranged', { classId: 3, spec: 'Survival' })).toEqual({ classId: 3, spec: undefined });
    expect(fitFiltersToRole('dps', { classId: 11, spec: 'Guardian' })).toEqual({ classId: 11, spec: undefined });
  });
});

describe('emptyLeaderboardMessage', () => {
  const base = { view: 'runs' as const, period: 'season' as const, query: '' };

  it('names the picked character first, then the search', () => {
    expect(emptyLeaderboardMessage({ ...base, character: { name: 'Napim', realm: 'Tauri' }, query: 'exa', dungeon: cos }))
      .toBe('No runs with Napim (Tauri) in Court of Stars.');
    expect(emptyLeaderboardMessage({ ...base, view: 'players', query: ' exa ' })).toBe('No players matching "exa".');
    expect(emptyLeaderboardMessage({ ...base, query: 'exa' })).toBe('No runs with a player matching "exa".');
  });

  it('describes the players filters', () => {
    const players = { ...base, view: 'players' as const };
    expect(emptyLeaderboardMessage({ ...players, classId: 10, spec: 'Brewmaster', realmName: 'Tauri' }))
      .toBe('No Brewmaster Monk on Tauri has a run yet.');
    expect(emptyLeaderboardMessage({ ...players, role: 'dps', dungeon: cos })).toBe('No DPS player has a run in Court of Stars yet.');
    expect(emptyLeaderboardMessage({ ...players, role: 'healer' })).toBe('No healer has a run yet.');
    expect(emptyLeaderboardMessage({ ...players, role: 'melee' })).toBe('No melee DPS player has a run yet.');
    expect(emptyLeaderboardMessage({ ...players, role: 'ranged', realmName: 'Tauri' }))
      .toBe('No ranged DPS player on Tauri has a run yet.');
  });

  it('names the class within a role, and a spec on its own', () => {
    const players = { ...base, view: 'players' as const };
    expect(emptyLeaderboardMessage({ ...players, role: 'dps', classId: 11 })).toBe('No Druid DPS player has a run yet.');
    expect(emptyLeaderboardMessage({ ...players, role: 'tank', classId: 11, realmName: 'Tauri' }))
      .toBe('No Druid tank on Tauri has a run yet.');
    expect(emptyLeaderboardMessage({ ...players, role: 'tank', classId: 11, spec: 'Guardian' }))
      .toBe('No Guardian Druid has a run yet.');
  });

  it('falls back to the period and the dungeon', () => {
    expect(emptyLeaderboardMessage({ ...base, period: 'week' })).toBe('No runs yet this week.');
    expect(emptyLeaderboardMessage({ ...base, period: 'week', dungeon: cos })).toBe('No Court of Stars runs yet this week.');
    expect(emptyLeaderboardMessage(base)).toBe('No runs recorded yet this season.');
    expect(emptyLeaderboardMessage({ ...base, dungeon: cos })).toBe('No Court of Stars runs recorded yet.');
  });

  it('names the picked week type on Runs', () => {
    const tyrannical = { ...base, week: 'tyrannical' as const };
    expect(emptyLeaderboardMessage(tyrannical)).toBe('No Tyrannical runs recorded yet this season.');
    expect(emptyLeaderboardMessage({ ...tyrannical, dungeon: cos })).toBe('No Tyrannical Court of Stars runs recorded yet.');
    expect(emptyLeaderboardMessage({ ...tyrannical, period: 'week' })).toBe('No Tyrannical runs yet this week.');
    expect(emptyLeaderboardMessage({ ...tyrannical, period: 'week', dungeon: cos }))
      .toBe('No Tyrannical Court of Stars runs yet this week.');
    expect(emptyLeaderboardMessage({ ...tyrannical, query: 'exa' })).toBe('No Tyrannical runs with a player matching "exa".');
    expect(emptyLeaderboardMessage({ ...tyrannical, character: { name: 'Napim', realm: 'Tauri' }, dungeon: cos }))
      .toBe('No Tyrannical runs with Napim (Tauri) in Court of Stars.');
  });

  it('leaves the week type out on Players and Guilds', () => {
    expect(emptyLeaderboardMessage({ ...base, view: 'players', week: 'fortified', query: 'exa' })).toBe('No players matching "exa".');
    expect(emptyLeaderboardMessage({ ...base, view: 'guilds', week: 'fortified' })).toBe('No guild runs recorded yet this season.');
  });

  it('speaks of guilds and guild runs on Guilds, leaving out the player filters', () => {
    const guilds = { ...base, view: 'guilds' as const };
    expect(emptyLeaderboardMessage({ ...guilds, query: ' out ', dungeon: cos })).toBe('No guilds matching "out" in Court of Stars.');
    expect(emptyLeaderboardMessage({ ...guilds, realmName: 'Tauri', classId: 10, role: 'healer' }))
      .toBe('No guild on Tauri has a guild run yet.');
    expect(emptyLeaderboardMessage({ ...guilds, realmName: 'Tauri', dungeon: cos }))
      .toBe('No guild on Tauri has a guild run in Court of Stars yet.');
    expect(emptyLeaderboardMessage({ ...guilds, classId: 10, period: 'week' })).toBe('No guild runs yet this week.');
    expect(emptyLeaderboardMessage({ ...guilds, period: 'week', dungeon: cos })).toBe('No Court of Stars guild runs yet this week.');
    expect(emptyLeaderboardMessage(guilds)).toBe('No guild runs recorded yet this season.');
    expect(emptyLeaderboardMessage({ ...guilds, dungeon: cos })).toBe('No Court of Stars guild runs recorded yet.');
  });
});

describe('parseLeaderboardView', () => {
  it('reads Runs, Players and Guilds from the address bar, and Runs from anything else', () => {
    expect(['players', 'guilds', 'runs', 'Guilds', null].map(parseLeaderboardView))
      .toEqual(['players', 'guilds', 'runs', 'runs', 'runs']);
  });
});

describe('parseGuildOrder', () => {
  it('reads Highest key and Most runs from the address bar, and the score from anything else', () => {
    expect(['key', 'runs', 'score', 'latest', null].map(parseGuildOrder)).toEqual(['key', 'runs', 'score', 'score', 'score']);
  });
});
