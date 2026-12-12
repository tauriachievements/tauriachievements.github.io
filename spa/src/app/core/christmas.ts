export interface Snowflake {
  readonly left: number;
  readonly size: number;
  readonly fall: number;
  readonly sway: number;
  readonly drift: number;
  readonly delay: number;
  readonly opacity: number;
}

export const SNOWFLAKE_COUNT = 40;

const LAST_DAY_IN_JANUARY = 6;
const GOLDEN_RATIO_FRACTION = 0.618034;
const SNOW_SEED = 1225;

export function isChristmasSeason(now: Date): boolean {
  return now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= LAST_DAY_IN_JANUARY);
}

export function snowflakes(count: number): Snowflake[] {
  const random = seededRandom(SNOW_SEED);
  return Array.from({ length: count }, (_, index) => {
    const nearness = random();
    const fall = round(22 - nearness * 8 - random() * 4, 1);
    return {
      left: round(((0.5 + index * GOLDEN_RATIO_FRACTION) % 1) * 100, 1),
      size: round(2 + nearness * 3, 1),
      fall,
      sway: round(3 + random() * 3, 1),
      drift: Math.round((random() * 2 - 1) * 30),
      delay: -round(random() * 0.95 * fall, 1),
      opacity: round(0.3 + nearness * 0.35 + random() * 0.15, 2)
    };
  });
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
