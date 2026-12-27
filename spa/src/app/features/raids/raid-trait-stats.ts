import { Role } from '../../game/wow';
import { compareKillOrder } from './raid-logs';
import { RaidBoss, RaidDifficulty, RaidSpec } from './raid-logs.types';
import { TraitSample, median } from './raid-traits';

export const MIN_RELATIVE = .25;

export const MIN_RATE_SAMPLES = 60;

export const MIN_CELL_SAMPLES = 3;

export const TWIN_ITEM_LEVEL_GAP = 2;

export const TWIN_TRAIT_GAP = 10;

export interface TraitBand {
  label: string;
  from?: number;
  to?: number;
}

function bandsFrom(edges: readonly number[]): TraitBand[] {
  return [
    { label: `<${edges[0]}`, to: edges[0] },
    ...edges.slice(1).map((edge, index) => ({ label: `${edges[index]}–${edge - 1}`, from: edges[index], to: edge })),
    { label: `${edges[edges.length - 1]}+`, from: edges[edges.length - 1] }
  ];
}

export const TRAIT_BANDS: readonly TraitBand[] = bandsFrom([20, 25, 30, 35, 40, 45, 50]);

export const ITEM_LEVEL_BANDS: readonly TraitBand[] = bandsFrom([850, 855, 860, 865, 870, 875, 880, 885]);

function bandIndex(bands: readonly TraitBand[], value: number): number {
  return bands.findIndex(band => (band.from === undefined || value >= band.from) && (band.to === undefined || value < band.to));
}

export interface TraitFilter {
  role: Role;
  difficulty?: string;
  specId?: number;
}

export function filterTraitSamples(samples: readonly TraitSample[], filter: TraitFilter): TraitSample[] {
  return samples.filter(sample =>
    sample.spec.role === filter.role
    && (filter.difficulty === undefined || sample.difficulty.slug === filter.difficulty)
    && (filter.specId === undefined || sample.spec.id === filter.specId)
    && sample.relative >= MIN_RELATIVE);
}

function encounterGroups(samples: readonly TraitSample[]): TraitSample[][] {
  const groups = new Map<string, TraitSample[]>();
  for (const sample of samples) {
    const key = `${sample.difficulty.slug}|${sample.boss.slug}|${sample.spec.id}`;
    const group = groups.get(key);
    if (group) {
      group.push(sample);
    } else {
      groups.set(key, [sample]);
    }
  }
  return [...groups.values()];
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export interface ExchangeRate {
  perTrait: number;
  perTraitError: number;
  perItemLevel: number;
  perItemLevelError: number;
  itemLevelsPerTrait?: number;
  samples: number;
}

interface CentredSample {
  x: number;
  t: number;
  y: number;
}

function centredSamples(samples: readonly TraitSample[]): { centred: CentredSample[]; groups: number } {
  const groups = encounterGroups(samples);
  const centred = groups.flatMap(group => {
    const itemLevel = mean(group.map(sample => sample.itemLevel));
    const traits = mean(group.map(sample => sample.traits));
    const relative = mean(group.map(sample => sample.relative));
    return group.map(sample => ({ x: sample.itemLevel - itemLevel, t: sample.traits - traits, y: sample.relative - relative }));
  });
  return { centred, groups: groups.length };
}

export function exchangeRate(samples: readonly TraitSample[], minSamples = MIN_RATE_SAMPLES): ExchangeRate | undefined {
  if (samples.length < minSamples) {
    return undefined;
  }

  const { centred, groups } = centredSamples(samples);
  let itemLevelSquares = 0;
  let traitSquares = 0;
  let crossProducts = 0;
  let itemLevelGain = 0;
  let traitGain = 0;
  for (const { x, t, y } of centred) {
    itemLevelSquares += x * x;
    traitSquares += t * t;
    crossProducts += x * t;
    itemLevelGain += x * y;
    traitGain += t * y;
  }

  const determinant = itemLevelSquares * traitSquares - crossProducts * crossProducts;
  const freedom = centred.length - groups - 2;
  if (!(determinant > 1e-9 * Math.max(1, itemLevelSquares * traitSquares)) || freedom < 1) {
    return undefined;
  }

  const perItemLevel = (traitSquares * itemLevelGain - crossProducts * traitGain) / determinant;
  const perTrait = (itemLevelSquares * traitGain - crossProducts * itemLevelGain) / determinant;
  const variance = centred.reduce((sum, { x, t, y }) => sum + (y - perItemLevel * x - perTrait * t) ** 2, 0) / freedom;
  const perTraitError = Math.sqrt(variance * itemLevelSquares / determinant);
  const perItemLevelError = Math.sqrt(variance * traitSquares / determinant);
  const clear = perTrait > 2 * perTraitError && perItemLevel > 2 * perItemLevelError;
  return {
    perTrait,
    perTraitError,
    perItemLevel,
    perItemLevelError,
    ...(clear ? { itemLevelsPerTrait: perTrait / perItemLevel } : {}),
    samples: samples.length
  };
}

export interface TraitCurvePoint {
  band: TraitBand;
  count: number;
  average?: number;
  adjusted?: number;
}

export function traitCurve(samples: readonly TraitSample[], perItemLevel: number): TraitCurvePoint[] {
  const sums = TRAIT_BANDS.map(() => ({ count: 0, relative: 0, adjusted: 0 }));
  for (const group of encounterGroups(samples)) {
    const itemLevel = mean(group.map(sample => sample.itemLevel));
    for (const sample of group) {
      const sum = sums[bandIndex(TRAIT_BANDS, sample.traits)];
      sum.count++;
      sum.relative += sample.relative;
      sum.adjusted += sample.relative - perItemLevel * (sample.itemLevel - itemLevel);
    }
  }

  const first = sums.findIndex(sum => sum.count > 0);
  if (first < 0) {
    return [];
  }
  const last = sums.length - 1 - [...sums].reverse().findIndex(sum => sum.count > 0);
  return TRAIT_BANDS.slice(first, last + 1).map((band, offset) => {
    const sum = sums[first + offset];
    return sum.count
      ? { band, count: sum.count, average: sum.relative / sum.count, adjusted: sum.adjusted / sum.count }
      : { band, count: 0, average: undefined, adjusted: undefined };
  });
}

export interface TraitGridCell {
  count: number;
  average: number;
}

export interface TraitGrid {
  itemLevels: TraitBand[];
  traits: TraitBand[];
  cells: Array<Array<TraitGridCell | undefined>>;
}

export function traitGrid(samples: readonly TraitSample[]): TraitGrid {
  if (!samples.length) {
    return { itemLevels: [], traits: [], cells: [] };
  }

  const placed = samples.map(sample => ({
    sample,
    itemLevel: bandIndex(ITEM_LEVEL_BANDS, sample.itemLevel),
    traits: bandIndex(TRAIT_BANDS, sample.traits)
  }));
  const itemLevelIndexes = placed.map(entry => entry.itemLevel);
  const traitIndexes = placed.map(entry => entry.traits);
  const firstItemLevel = itemLevelIndexes.reduce((low, value) => Math.min(low, value));
  const lastItemLevel = itemLevelIndexes.reduce((high, value) => Math.max(high, value));
  const firstTraits = traitIndexes.reduce((low, value) => Math.min(low, value));
  const lastTraits = traitIndexes.reduce((high, value) => Math.max(high, value));

  const sums = Array.from({ length: lastTraits - firstTraits + 1 }, () =>
    Array.from({ length: lastItemLevel - firstItemLevel + 1 }, () => ({ count: 0, total: 0 })));
  for (const entry of placed) {
    const sum = sums[entry.traits - firstTraits][entry.itemLevel - firstItemLevel];
    sum.count++;
    sum.total += entry.sample.relative;
  }

  return {
    itemLevels: ITEM_LEVEL_BANDS.slice(firstItemLevel, lastItemLevel + 1),
    traits: TRAIT_BANDS.slice(firstTraits, lastTraits + 1),
    cells: sums.map(row => row.map(sum => sum.count ? { count: sum.count, average: sum.total / sum.count } : undefined))
  };
}

export interface GearTwinKill {
  boss: RaidBoss;
  difficulty: RaidDifficulty;
  more: TraitSample;
  fewer: TraitSample;
  gain: number;
}

export interface GearTwin {
  more: TraitSample;
  fewer: TraitSample;
  spec: RaidSpec;
  traitGap: number;
  kills: GearTwinKill[];
  wins: number;
  medianGain: number;
}

export function gearTwins(samples: readonly TraitSample[]): GearTwin[] {
  const byKill = new Map<string, TraitSample[]>();
  for (const sample of samples) {
    const key = `${sample.realm}|${sample.logId}|${sample.spec.id}`;
    const list = byKill.get(key);
    if (list) {
      list.push(sample);
    } else {
      byKill.set(key, [sample]);
    }
  }

  const pairs = new Map<string, GearTwinKill[]>();
  for (const members of byKill.values()) {
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const [more, fewer] = members[i].traits >= members[j].traits ? [members[i], members[j]] : [members[j], members[i]];
        if (Math.abs(more.itemLevel - fewer.itemLevel) > TWIN_ITEM_LEVEL_GAP || more.traits - fewer.traits < TWIN_TRAIT_GAP) {
          continue;
        }
        const key = `${more.key}|${fewer.key}|${more.spec.id}`;
        const entry: GearTwinKill = { boss: more.boss, difficulty: more.difficulty, more, fewer, gain: more.value / fewer.value - 1 };
        const list = pairs.get(key);
        if (list) {
          list.push(entry);
        } else {
          pairs.set(key, [entry]);
        }
      }
    }
  }

  return [...pairs.values()]
    .map((kills): GearTwin => {
      kills.sort((a, b) => a.difficulty.id - b.difficulty.id || compareKillOrder(a.boss, b.boss));
      const widest = kills.reduce((best, entry) => entry.more.traits - entry.fewer.traits > best.more.traits - best.fewer.traits ? entry : best);
      return {
        more: widest.more,
        fewer: widest.fewer,
        spec: widest.more.spec,
        traitGap: widest.more.traits - widest.fewer.traits,
        kills,
        wins: kills.filter(entry => entry.gain > 0).length,
        medianGain: median(kills.map(entry => entry.gain))
      };
    })
    .sort((a, b) => b.traitGap - a.traitGap || b.kills.length - a.kills.length || b.medianGain - a.medianGain
      || a.more.character.name.localeCompare(b.more.character.name));
}

export interface TwinSummary {
  pairs: number;
  kills: number;
  wins: number;
  medianGain: number;
}

export function twinSummary(twins: readonly GearTwin[]): TwinSummary {
  const kills = twins.flatMap(twin => twin.kills);
  return {
    pairs: twins.length,
    kills: kills.length,
    wins: kills.filter(entry => entry.gain > 0).length,
    medianGain: median(kills.map(entry => entry.gain))
  };
}

function mostTraitsPerCharacter(samples: readonly TraitSample[]): TraitSample[] {
  const best = new Map<string, TraitSample>();
  for (const sample of samples) {
    const known = best.get(sample.key);
    if (!known || sample.traits > known.traits || (sample.traits === known.traits && sample.itemLevel > known.itemLevel)) {
      best.set(sample.key, sample);
    }
  }
  return [...best.values()];
}

export function traitLeaders(samples: readonly TraitSample[], limit: number): TraitSample[] {
  return mostTraitsPerCharacter(samples)
    .sort((a, b) => b.traits - a.traits || b.itemLevel - a.itemLevel || a.character.name.localeCompare(b.character.name))
    .slice(0, limit);
}

export interface SpecTraitRow {
  spec: RaidSpec;
  characters: number;
  medianTraits: number;
  medianItemLevel: number;
}

export function specTraitRows(samples: readonly TraitSample[]): SpecTraitRow[] {
  const bySpec = new Map<RaidSpec, TraitSample[]>();
  for (const sample of samples) {
    const list = bySpec.get(sample.spec);
    if (list) {
      list.push(sample);
    } else {
      bySpec.set(sample.spec, [sample]);
    }
  }

  return [...bySpec].map(([spec, specSamples]): SpecTraitRow => {
    const characters = mostTraitsPerCharacter(specSamples);
    return {
      spec,
      characters: characters.length,
      medianTraits: median(characters.map(sample => sample.traits)),
      medianItemLevel: median(characters.map(sample => sample.itemLevel))
    };
  }).sort((a, b) => b.medianTraits - a.medianTraits || b.characters - a.characters || a.spec.id - b.spec.id);
}

export interface TraitOverview {
  characters: number;
  kills: number;
  medianTraits: number;
  medianItemLevel: number;
  mostTraits: number;
}

export function traitOverview(samples: readonly TraitSample[]): TraitOverview {
  const characters = mostTraitsPerCharacter(samples);
  return {
    characters: characters.length,
    kills: samples.length,
    medianTraits: median(characters.map(sample => sample.traits)),
    medianItemLevel: median(characters.map(sample => sample.itemLevel)),
    mostTraits: characters.reduce((most, sample) => Math.max(most, sample.traits), 0)
  };
}

const NEUTRAL_BAND = .025;

const FULL_STRENGTH_AT = .5;

export function relativeColor(relative: number): string {
  const difference = relative - 1;
  if (Math.abs(difference) < NEUTRAL_BAND) {
    return 'rgba(255, 255, 255, 0.060)';
  }
  const alpha = (.08 + .46 * Math.min(1, Math.abs(difference) / FULL_STRENGTH_AT)).toFixed(3);
  return difference > 0 ? `rgba(247, 181, 0, ${alpha})` : `rgba(91, 156, 245, ${alpha})`;
}

export interface CurveBar extends TraitCurvePoint {
  direction: 'up' | 'down' | 'none';
  size: number;
}

export function curveBars(curve: readonly TraitCurvePoint[]): CurveBar[] {
  const furthest = curve.reduce((most, point) => point.adjusted === undefined ? most : Math.max(most, Math.abs(point.adjusted - 1)), 0);
  return curve.map(point => {
    const difference = point.adjusted === undefined ? 0 : point.adjusted - 1;
    return {
      ...point,
      direction: difference > 0 ? 'up' : difference < 0 ? 'down' : 'none',
      size: furthest > 0 ? Math.round(Math.abs(difference) / furthest * 100) : 0
    };
  });
}

export function shortBandLabel(band: TraitBand): string {
  return band.to === undefined ? band.label : `${band.from ?? band.label}`;
}

export function formatRelative(relative: number): string {
  return `${Math.round(relative * 100)}%`;
}

export function formatGain(gain: number): string {
  const percent = Math.round(gain * 100);
  return percent > 0 ? `+${percent}%` : percent < 0 ? `−${-percent}%` : '0%';
}

export function formatRate(rate: number): string {
  const tenths = Math.round(rate * 1000);
  const text = (Math.abs(tenths) / 10).toFixed(1);
  return tenths > 0 ? `+${text}%` : tenths < 0 ? `−${text}%` : '0.0%';
}

export function rateBars(rate: ExchangeRate | undefined): { trait: number; itemLevel: number } {
  const trait = Math.max(0, rate?.perTrait ?? 0);
  const itemLevel = Math.max(0, rate?.perItemLevel ?? 0);
  const larger = Math.max(trait, itemLevel);
  return larger > 0
    ? { trait: Math.round(trait / larger * 100), itemLevel: Math.round(itemLevel / larger * 100) }
    : { trait: 0, itemLevel: 0 };
}

export function formatDecimal(value: number): string {
  return String(Math.round(value * 10) / 10);
}

export function rateHeadline(rate: ExchangeRate | undefined): string {
  if (!rate) {
    return 'Not enough kills with traits yet';
  }
  if (rate.itemLevelsPerTrait === undefined) {
    return 'No clear gain from traits yet';
  }
  const levels = formatDecimal(rate.itemLevelsPerTrait);
  return `1 trait ≈ ${levels} item level${levels === '1' ? '' : 's'}`;
}
