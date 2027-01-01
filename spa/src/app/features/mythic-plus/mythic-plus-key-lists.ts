export type KeyTimeOrder = 'fastest' | 'slowest';

export interface KeyList {
  readonly order: KeyTimeOrder;
  readonly title: string;
}

export const FASTEST_KEYS: KeyList = { order: 'fastest', title: 'Fastest Mythic+ keys' };

export const SLOWEST_KEYS: KeyList = { order: 'slowest', title: 'Slowest Mythic+ keys' };
