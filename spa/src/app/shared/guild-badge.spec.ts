import { describe, expect, it } from 'vitest';
import { guildBadge } from './guild-badge';

describe('guildBadge', () => {
  it('hangs the nuts on deeznuts of Evermoon, in any case', () => {
    expect(guildBadge({ name: 'deeznuts', realm: 'Evermoon' })).toBe('nuts');
    expect(guildBadge({ name: 'DeezNuts', realm: 'Evermoon' })).toBe('nuts');
  });

  it('puts the skull on Punishers of Evermoon, in any case', () => {
    expect(guildBadge({ name: 'Punishers', realm: 'Evermoon' })).toBe('skull');
    expect(guildBadge({ name: 'punishers', realm: 'Evermoon' })).toBe('skull');
  });

  it('gives a namesake on another realm, a near namesake, every other guild and no guild no badge', () => {
    expect(guildBadge({ name: 'deeznuts', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Punishers', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Tpunisher', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: 'Miracle', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: '', realm: 'Evermoon' })).toBeNull();
  });
});
