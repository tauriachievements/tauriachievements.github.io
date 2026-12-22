import { describe, expect, it } from 'vitest';
import { raidImageInfo } from './raid-tier-list-image';

describe('raidImageInfo', () => {
  it('heads the image with the raid and the difficulty in its colour, and names the file after both', () => {
    const info = raidImageInfo({ name: 'The Emerald Nightmare', slug: 'emerald-nightmare' }, { slug: 'mythic', name: 'Mythic' });
    expect(info).toEqual({
      kicker: 'TAURI LEGION · RAID LOGS',
      scope: 'The Emerald Nightmare',
      tag: 'Mythic',
      tagColor: '#ff8000',
      method: "Each spec's top 10 scores, averaged: HPS for healers, DPS for everyone else.",
      fileStem: 'emerald-nightmare-mythic'
    });
  });
});
