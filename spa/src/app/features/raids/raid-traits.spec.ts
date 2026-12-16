import { describe, expect, it } from 'vitest';
import { RaidBoss, RaidCharacter, RaidDifficulty, RaidKillDetails, RaidMember, RaidSpec } from './raid-logs.types';
import { MIN_BASELINE_CHARACTERS, buildTraitSnapshot, decodeTraitSnapshot } from './raid-traits';

const boss = (index: number, slug: string): RaidBoss => ({ id: index, slug, name: slug, shortName: slug, index, portrait: '' });
const nythendra = boss(0, 'nythendra');
const ursoc = boss(1, 'ursoc');
const heroic: RaidDifficulty = { id: 15, slug: 'heroic', name: 'Heroic', shortName: 'HC', kills: 1 };
const mythic: RaidDifficulty = { id: 16, slug: 'mythic', name: 'Mythic', shortName: 'M', kills: 1 };

const fire: RaidSpec = { id: 63, classId: 8, name: 'Fire', role: 'dps', range: 'ranged' };
const holy: RaidSpec = { id: 65, classId: 2, name: 'Holy', role: 'healer' };

const characters = new Map<string, RaidCharacter>();
function character(name: string, classId = 8, former = false): RaidCharacter {
  const key = `${name}|${former}`;
  let known = characters.get(key);
  if (!known) {
    known = { name, realm: 'Tauri', classId, race: 1, gender: 0, guild: '', ...(former ? { former } : {}) };
    characters.set(key, known);
  }
  return known;
}

function member(name: string, spec: RaidSpec, value: number, itemLevel: number, traits?: number, former = false): RaidMember {
  return {
    character: character(name, spec.classId, former),
    spec,
    itemLevel,
    damage: 0,
    healing: 0,
    absorbs: 0,
    overhealing: 0,
    damageTaken: 0,
    interrupts: 0,
    dispels: 0,
    dps: spec.role === 'healer' ? 0 : value,
    hps: spec.role === 'healer' ? value : 0,
    talents: '',
    trinkets: [],
    ...(traits === undefined ? {} : { traits })
  };
}

function kill(logId: number, killedAt: number, members: RaidMember[], raidBoss = nythendra, difficulty = heroic, invalid?: string): RaidKillDetails {
  return {
    realm: 'Tauri',
    logId,
    boss: raidBoss,
    difficulty,
    killedAt,
    fightMs: 300_000,
    faction: 0,
    wipes: 0,
    deaths: 0,
    resurrects: 0,
    items: [],
    members,
    ...(invalid ? { invalid } : {})
  };
}

const fireField = (logId: number, killedAt: number, extra: RaidMember[] = []) => kill(logId, killedAt, [
  member('A', fire, 100_000, 860),
  member('B', fire, 200_000, 865),
  member('C', fire, 300_000, 870),
  member('D', fire, 400_000, 875),
  ...extra
]);

describe('buildTraitSnapshot', () => {
  it('keeps each character\'s best kill with traits, against the median of everyone\'s best kill', () => {
    const file = buildTraitSnapshot([
      fireField(1, 1_000, [member('E', fire, 500_000, 880)]),
      kill(2, 2_000, [member('E', fire, 450_000, 881, 40), member('F', fire, 250_000, 870, 30)]),
      kill(3, 3_000, [member('E', fire, 420_000, 882, 41)])
    ], '2026-12-16T10:00:00Z');

    expect(file.version).toBe(1);
    expect(file.generatedAt).toBe('2026-12-16T10:00:00Z');
    expect(file.bosses).toEqual(['nythendra']);
    expect(file.difficulties).toEqual(['heroic']);
    expect(file.players).toEqual([['E', 'Tauri', 8], ['F', 'Tauri', 8]]);
    expect(file.rows).toEqual([
      [0, 63, 0, 0, 881, 40, 450_000, 275_000, 'Tauri', 2, 2],
      [1, 63, 0, 0, 870, 30, 250_000, 275_000, 'Tauri', 2, 2]
    ]);
  });

  it('works each difficulty and boss out on its own', () => {
    const file = buildTraitSnapshot([
      fireField(1, 1_000, [member('E', fire, 500_000, 880, 40)]),
      { ...fireField(2, 1_000, [member('E', fire, 900_000, 880, 41)]), difficulty: mythic },
      { ...fireField(3, 1_000, [member('E', fire, 50_000, 880, 42)]), boss: ursoc }
    ]);

    expect(file.generatedAt).toBeUndefined();
    expect(file.bosses).toEqual(['nythendra', 'ursoc']);
    expect(file.difficulties).toEqual(['heroic', 'mythic']);
    expect(file.rows.map(row => [row[2], row[3], row[5], row[7]])).toEqual([
      [0, 0, 40, 300_000],
      [1, 0, 42, 200_000],
      [0, 1, 41, 300_000]
    ]);
  });

  it('measures healers on HPS', () => {
    const file = buildTraitSnapshot([kill(1, 1_000, [
      member('H1', holy, 100_000, 870),
      member('H2', holy, 200_000, 870),
      member('H3', holy, 300_000, 870),
      member('H4', holy, 400_000, 870),
      member('H5', holy, 500_000, 870, 35)
    ])]);

    expect(file.rows).toEqual([[0, 65, 0, 0, 870, 35, 500_000, 300_000, 'Tauri', 1, 1]]);
  });

  it(`leaves out a spec with fewer than ${MIN_BASELINE_CHARACTERS} characters on the boss, invalid logs and former characters`, () => {
    const file = buildTraitSnapshot([
      kill(1, 1_000, [member('A', fire, 100_000, 870, 30), member('B', fire, 200_000, 870)]),
      kill(2, 1_000, [member('H', holy, 100_000, 870, 30)], ursoc),
      fireField(3, 1_000, [member('E', fire, 500_000, 880, 40, true)]),
      { ...fireField(4, 1_000, [member('G', fire, 500_000, 880, 40)]), invalid: 'Bug abuse' }
    ]);

    expect(file.rows).toEqual([]);
    expect(file.players).toEqual([]);
  });

  it('rounds per-second values and the median to whole numbers', () => {
    const file = buildTraitSnapshot([kill(1, 1_000, [
      member('A', fire, 100_000.4, 870),
      member('B', fire, 200_000.5, 870),
      member('C', fire, 300_000.6, 870),
      member('D', fire, 400_000.4, 870, 30)
    ]), kill(2, 1_000, [member('E', fire, 500_000.7, 870)])]);

    expect(file.rows.map(row => [row[6], row[7]])).toEqual([[400_000, 300_001]]);
  });
});

describe('decodeTraitSnapshot', () => {
  const specs = new Map([[fire.id, fire], [holy.id, holy]]);

  it('turns rows back into samples with the share of the median', () => {
    const [sample] = decodeTraitSnapshot({
      version: 1,
      bosses: ['nythendra'],
      difficulties: ['heroic'],
      players: [['E', 'Tauri', 8]],
      rows: [[0, 63, 0, 0, 881, 40, 450_000, 300_000, 'Tauri', 2, 1_765_000_000]]
    }, { bosses: [nythendra, ursoc], difficulties: [heroic, mythic], specs });

    expect(sample).toEqual({
      character: { name: 'E', realm: 'Tauri', classId: 8 },
      key: 'tauri/E',
      spec: fire,
      boss: nythendra,
      difficulty: heroic,
      itemLevel: 881,
      traits: 40,
      value: 450_000,
      median: 300_000,
      relative: 1.5,
      realm: 'Tauri',
      logId: 2,
      killedAt: 1_765_000_000_000
    });
  });

  it('skips a row whose boss, difficulty, spec or player the index or file doesn\'t know', () => {
    const samples = decodeTraitSnapshot({
      version: 1,
      bosses: ['nythendra', 'xavius'],
      difficulties: ['heroic', 'normal'],
      players: [['E', 'Tauri', 8]],
      rows: [
        [0, 63, 1, 0, 881, 40, 450_000, 300_000, 'Tauri', 2, 1],
        [0, 63, 0, 1, 881, 40, 450_000, 300_000, 'Tauri', 2, 1],
        [0, 999, 0, 0, 881, 40, 450_000, 300_000, 'Tauri', 2, 1],
        [5, 63, 0, 0, 881, 40, 450_000, 300_000, 'Tauri', 2, 1],
        [0, 63, 0, 0, 881, 40, 450_000, 0, 'Tauri', 2, 1]
      ]
    }, { bosses: [nythendra], difficulties: [heroic], specs });

    expect(samples).toEqual([]);
  });
});
