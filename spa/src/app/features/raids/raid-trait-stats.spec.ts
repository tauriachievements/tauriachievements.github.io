import { describe, expect, it } from 'vitest';
import { RaidBoss, RaidDifficulty, RaidSpec } from './raid-logs.types';
import { TraitSample } from './raid-traits';
import {
  ITEM_LEVEL_BANDS,
  TRAIT_BANDS,
  exchangeRate,
  filterTraitSamples,
  formatGain,
  formatRelative,
  gearTwins,
  rateHeadline,
  specTraitRows,
  traitCurve,
  traitGrid,
  traitLeaders,
  curveBars,
  formatRate,
  shortBandLabel,
  rateBars,
  relativeColor,
  traitOverview,
  twinSummary
} from './raid-trait-stats';

const boss = (index: number, slug: string): RaidBoss => ({ id: index, slug, name: slug, shortName: slug, index, portrait: '' });
const nythendra = boss(0, 'nythendra');
const ursoc = boss(1, 'ursoc');
const heroic: RaidDifficulty = { id: 15, slug: 'heroic', name: 'Heroic', shortName: 'HC', kills: 1 };
const mythic: RaidDifficulty = { id: 16, slug: 'mythic', name: 'Mythic', shortName: 'M', kills: 1 };

const fire: RaidSpec = { id: 63, classId: 8, name: 'Fire', role: 'dps', range: 'ranged' };
const frost: RaidSpec = { id: 64, classId: 8, name: 'Frost', role: 'dps', range: 'ranged' };
const holy: RaidSpec = { id: 65, classId: 2, name: 'Holy', role: 'healer' };

interface SampleOptions {
  spec?: RaidSpec;
  boss?: RaidBoss;
  difficulty?: RaidDifficulty;
  logId?: number;
}

function sample(name: string, itemLevel: number, traits: number, relative: number, options: SampleOptions = {}): TraitSample {
  const spec = options.spec ?? fire;
  return {
    character: { name, realm: 'Tauri', classId: spec.classId },
    key: `tauri/${name}`,
    spec,
    boss: options.boss ?? nythendra,
    difficulty: options.difficulty ?? heroic,
    itemLevel,
    traits,
    value: relative * 100_000,
    median: 100_000,
    relative,
    realm: 'Tauri',
    logId: options.logId ?? 1,
    killedAt: 1_000
  };
}

const planted = (itemLevel: number, traits: number, base = 1, options: SampleOptions = {}) =>
  sample(`P${itemLevel}-${traits}-${base}`, itemLevel, traits, base + .01 * (itemLevel - 870) + .02 * (traits - 30), options);

describe('filterTraitSamples', () => {
  const samples = [
    sample('A', 870, 30, 1),
    sample('B', 870, 30, 1, { difficulty: mythic }),
    sample('C', 870, 30, 1, { spec: frost }),
    sample('D', 870, 30, 1, { spec: holy }),
    sample('E', 870, 30, .2)
  ];

  it('keeps the role, leaving out kills under a quarter of the median', () => {
    expect(filterTraitSamples(samples, { role: 'dps' }).map(entry => entry.character.name)).toEqual(['A', 'B', 'C']);
    expect(filterTraitSamples(samples, { role: 'healer' }).map(entry => entry.character.name)).toEqual(['D']);
  });

  it('narrows to a difficulty and a spec', () => {
    expect(filterTraitSamples(samples, { role: 'dps', difficulty: 'mythic' }).map(entry => entry.character.name)).toEqual(['B']);
    expect(filterTraitSamples(samples, { role: 'dps', specId: 64 }).map(entry => entry.character.name)).toEqual(['C']);
  });
});

describe('exchangeRate', () => {
  const heroicGroup = [planted(870, 30), planted(875, 30), planted(870, 40), planted(880, 35), planted(865, 45)];
  const mythicGroup = [880, 885, 890].map((itemLevel, index) => planted(itemLevel, 40 + index * 2 - (index === 2 ? 3 : 0), 1.5, { difficulty: mythic }));

  it('measures the gain per trait and per item level inside each spec, boss and difficulty', () => {
    const rate = exchangeRate([...heroicGroup, ...mythicGroup], 4)!;

    expect(rate.perTrait).toBeCloseTo(.02, 10);
    expect(rate.perItemLevel).toBeCloseTo(.01, 10);
    expect(rate.itemLevelsPerTrait).toBeCloseTo(2, 10);
    expect(rate.perTraitError).toBeCloseTo(0, 10);
    expect(rate.perItemLevelError).toBeCloseTo(0, 10);
    expect(rate.samples).toBe(8);
  });

  it('gives no exchange rate while the trait gain is within two standard errors of nothing', () => {
    const noisy = [
      sample('A', 870, 30, 1),
      sample('B', 880, 31, 1.1),
      sample('C', 875, 38, 1.12),
      sample('D', 865, 33, .9),
      sample('E', 872, 40, .99),
      sample('F', 878, 35, 1.06)
    ];

    const rate = exchangeRate(noisy, 4)!;

    expect(rate.perTrait).toBeGreaterThan(0);
    expect(rate.perTraitError * 2).toBeGreaterThan(rate.perTrait);
    expect(rate.perItemLevel).toBeGreaterThan(rate.perItemLevelError * 2);
    expect(rate.itemLevelsPerTrait).toBeUndefined();
  });

  it('has no exchange rate when traits bring nothing', () => {
    const flat = [sample('A', 870, 30, 1), sample('B', 880, 31, 1.1), sample('C', 875, 45, 1.05), sample('D', 865, 40, .95)];

    const rate = exchangeRate(flat, 4)!;

    expect(rate.perTrait).toBeLessThanOrEqual(0);
    expect(rate.itemLevelsPerTrait).toBeUndefined();
  });

  it('needs enough kills and some spread in both item level and traits', () => {
    expect(exchangeRate(heroicGroup, 6)).toBeUndefined();
    expect(exchangeRate([sample('A', 870, 30, 1), sample('B', 875, 30, 1.1), sample('C', 880, 30, 1.2)], 3)).toBeUndefined();
    expect(exchangeRate([sample('A', 870, 30, 1), sample('B', 870, 30, 1.1, { boss: ursoc })], 1)).toBeUndefined();
  });
});

describe('bands', () => {
  it('cover every value, open at both ends', () => {
    expect(TRAIT_BANDS.map(band => band.label)).toEqual(['<20', '20–24', '25–29', '30–34', '35–39', '40–44', '45–49', '50+']);
    expect(ITEM_LEVEL_BANDS[0].label).toBe('<850');
    expect(ITEM_LEVEL_BANDS[1].label).toBe('850–854');
    expect(ITEM_LEVEL_BANDS[ITEM_LEVEL_BANDS.length - 1].label).toBe('885+');
  });
});

describe('traitCurve', () => {
  it('averages each trait band with item level evened out inside each spec, boss and difficulty', () => {
    const curve = traitCurve([sample('A', 870, 22, 1), sample('B', 880, 41, 1.2)], .01);

    expect(curve.map(point => point.band.label)).toEqual(['20–24', '25–29', '30–34', '35–39', '40–44']);
    expect(curve[0]).toMatchObject({ count: 1, average: 1 });
    expect(curve[0].adjusted).toBeCloseTo(1.05, 10);
    expect(curve[1]).toMatchObject({ count: 0, average: undefined, adjusted: undefined });
    expect(curve[4].adjusted).toBeCloseTo(1.15, 10);
  });

  it('is empty without samples', () => {
    expect(traitCurve([], .01)).toEqual([]);
  });
});

describe('traitGrid', () => {
  it('averages the share of the median per item level and trait band, over the bands that have kills', () => {
    const grid = traitGrid([sample('A', 862, 33, 1.1), sample('B', 863, 31, .9), sample('C', 877, 47, 1.3)]);

    expect(grid.itemLevels.map(band => band.label)).toEqual(['860–864', '865–869', '870–874', '875–879']);
    expect(grid.traits.map(band => band.label)).toEqual(['30–34', '35–39', '40–44', '45–49']);
    expect(grid.cells[0][0]).toEqual({ count: 2, average: 1 });
    expect(grid.cells[3][3]).toEqual({ count: 1, average: 1.3 });
    expect(grid.cells[1][1]).toBeUndefined();
  });

  it('is empty without samples', () => {
    expect(traitGrid([])).toEqual({ itemLevels: [], traits: [], cells: [] });
  });
});

describe('gearTwins', () => {
  const samples = [
    sample('P', 875, 47, 4.6, { logId: 1 }),
    sample('Q', 874, 34, 2.7, { logId: 1 }),
    sample('R', 880, 30, 5, { logId: 1 }),
    sample('S', 875, 40, 4, { logId: 1 }),
    sample('F', 874, 20, 1, { logId: 1, spec: frost }),
    sample('P', 875, 47, 4.4, { logId: 2, boss: ursoc }),
    sample('Q', 874, 34, 4.5, { logId: 2, boss: ursoc })
  ];

  it('pairs players of one spec in the same kill with item levels 2 apart and traits 10 apart', () => {
    const [twin, ...rest] = gearTwins(samples);

    expect(rest).toEqual([]);
    expect(twin.more.character.name).toBe('P');
    expect(twin.fewer.character.name).toBe('Q');
    expect(twin.spec).toBe(fire);
    expect(twin.traitGap).toBe(13);
    expect(twin.kills.map(entry => entry.boss.slug)).toEqual(['nythendra', 'ursoc']);
    expect(twin.wins).toBe(1);
    expect(twin.kills[0].gain).toBeCloseTo(4.6 / 2.7 - 1, 10);
    expect(twin.medianGain).toBeCloseTo((4.6 / 2.7 - 1 + 4.4 / 4.5 - 1) / 2, 10);
  });

  it("lists a pair's kills by difficulty, then in the order raiders kill the bosses", () => {
    const kill = (logId: number, slug: string, index: number, difficulty: RaidDifficulty) => [
      sample('P', 875, 47, 2, { logId, boss: boss(index, slug), difficulty }),
      sample('Q', 875, 34, 1, { logId, boss: boss(index, slug), difficulty })
    ];
    const [twin] = gearTwins([
      ...kill(1, 'nythendra', 0, mythic),
      ...kill(2, 'ilgynoth', 1, heroic),
      ...kill(3, 'elerethe-renferal', 2, heroic),
      ...kill(4, 'ursoc', 3, heroic)
    ]);

    expect(twin.kills.map(entry => `${entry.difficulty.slug} ${entry.boss.slug}`))
      .toEqual(['heroic ursoc', 'heroic elerethe-renferal', 'heroic ilgynoth', 'mythic nythendra']);
  });

  it('puts the widest trait gap first', () => {
    const twins = gearTwins([
      sample('A', 870, 40, 1, { logId: 5 }),
      sample('B', 870, 30, 1, { logId: 5 }),
      sample('C', 870, 50, 1, { logId: 6 }),
      sample('D', 870, 30, 1, { logId: 6 })
    ]);

    expect(twins.map(twin => twin.more.character.name)).toEqual(['C', 'A']);
  });

  it('sums up every shared kill', () => {
    expect(twinSummary(gearTwins(samples))).toEqual({ pairs: 1, kills: 2, wins: 1, medianGain: (4.6 / 2.7 - 1 + 4.4 / 4.5 - 1) / 2 });
    expect(twinSummary([])).toEqual({ pairs: 0, kills: 0, wins: 0, medianGain: 0 });
  });
});

describe('traitLeaders', () => {
  it('lists each character once, at their most traits, most first', () => {
    const leaders = traitLeaders([
      sample('P', 875, 46, 1),
      sample('P', 876, 47, 1, { boss: ursoc }),
      sample('R', 880, 30, 1),
      sample('S', 875, 40, 1)
    ], 2);

    expect(leaders.map(entry => [entry.character.name, entry.traits, entry.itemLevel])).toEqual([['P', 47, 876], ['S', 40, 875]]);
  });
});

describe('specTraitRows', () => {
  it('gives each spec its characters and their median traits and item level, most traits first', () => {
    const rows = specTraitRows([
      sample('P', 875, 47, 1),
      sample('P', 870, 44, 1, { boss: ursoc }),
      sample('Q', 874, 34, 1),
      sample('R', 880, 30, 1),
      sample('S', 875, 40, 1),
      sample('F', 860, 20, 1, { spec: frost })
    ]);

    expect(rows.map(row => [row.spec.name, row.characters, row.medianTraits, row.medianItemLevel])).toEqual([
      ['Fire', 4, 37, 875],
      ['Frost', 1, 20, 860]
    ]);
  });
});

describe('traitOverview', () => {
  it('counts characters and kills, with the median and the most traits', () => {
    expect(traitOverview([
      sample('P', 875, 47, 1),
      sample('P', 870, 44, 1, { boss: ursoc }),
      sample('Q', 874, 34, 1),
      sample('R', 880, 30, 1)
    ])).toEqual({ characters: 3, kills: 4, medianTraits: 34, medianItemLevel: 875, mostTraits: 47 });
    expect(traitOverview([])).toEqual({ characters: 0, kills: 0, medianTraits: 0, medianItemLevel: 0, mostTraits: 0 });
  });
});

describe('formatting', () => {
  it('writes shares of the median and gains as whole percents', () => {
    expect(formatRelative(1.046)).toBe('105%');
    expect(formatGain(.273)).toBe('+27%');
    expect(formatGain(-.05)).toBe('−5%');
    expect(formatGain(.001)).toBe('0%');
  });

  it('shortens a band to its lower end, and keeps the open ends', () => {
    expect(shortBandLabel({ label: '<20', to: 20 })).toBe('<20');
    expect(shortBandLabel({ label: '20–24', from: 20, to: 25 })).toBe('20');
    expect(shortBandLabel({ label: '50+', from: 50 })).toBe('50+');
  });

  it('turns an exchange rate into the page\'s headline', () => {
    expect(rateHeadline(undefined)).toBe('Not enough kills with traits yet');
    const errors = { perTraitError: .001, perItemLevelError: .001, samples: 100 };
    expect(rateHeadline({ ...errors, perTrait: -.001, perItemLevel: .015 })).toBe('No clear gain from traits yet');
    expect(rateHeadline({ ...errors, perTrait: .0097, perItemLevel: .0152, itemLevelsPerTrait: .638 })).toBe('1 trait ≈ 0.6 item levels');
    expect(rateHeadline({ ...errors, perTrait: .02, perItemLevel: .02, itemLevelsPerTrait: 1 })).toBe('1 trait ≈ 1 item level');
  });
});

describe('relativeColor', () => {
  it('stays grey around the median, then turns gold above it and blue below it, at most half strength', () => {
    expect(relativeColor(1.01)).toBe('rgba(255, 255, 255, 0.060)');
    expect(relativeColor(1.25)).toBe('rgba(247, 181, 0, 0.310)');
    expect(relativeColor(2)).toBe('rgba(247, 181, 0, 0.540)');
    expect(relativeColor(.75)).toBe('rgba(91, 156, 245, 0.310)');
    expect(relativeColor(.1)).toBe('rgba(91, 156, 245, 0.540)');
  });
});

describe('curveBars', () => {
  it('sizes each bar from the median line against the furthest one', () => {
    const bars = curveBars([
      { band: TRAIT_BANDS[1], count: 4, average: .8, adjusted: .9 },
      { band: TRAIT_BANDS[2], count: 0, average: undefined, adjusted: undefined },
      { band: TRAIT_BANDS[3], count: 6, average: 1.3, adjusted: 1.2 }
    ]);

    expect(bars.map(bar => [bar.direction, bar.size])).toEqual([['down', 50], ['none', 0], ['up', 100]]);
  });
});

describe('formatRate', () => {
  it('writes a gain per trait or item level with one decimal and its sign', () => {
    expect(formatRate(.0097)).toBe('+1.0%');
    expect(formatRate(-.0029)).toBe('−0.3%');
    expect(formatRate(.0004)).toBe('0.0%');
  });
});

describe('rateBars', () => {
  it('sizes the per-trait and per-item-level gains against the larger one, nothing for a loss', () => {
    expect(rateBars({ perTrait: .01, perTraitError: 0, perItemLevel: .02, perItemLevelError: 0, samples: 100 })).toEqual({ trait: 50, itemLevel: 100 });
    expect(rateBars({ perTrait: -.01, perTraitError: 0, perItemLevel: .02, perItemLevelError: 0, samples: 100 })).toEqual({ trait: 0, itemLevel: 100 });
    expect(rateBars(undefined)).toEqual({ trait: 0, itemLevel: 0 });
  });
});
