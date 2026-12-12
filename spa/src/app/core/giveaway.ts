export const GIVEAWAY_ENDS_AT = new Date('2026-12-26T19:00:00+01:00');

export function isGiveawayRunning(now: Date): boolean {
  return now.getTime() < GIVEAWAY_ENDS_AT.getTime();
}
