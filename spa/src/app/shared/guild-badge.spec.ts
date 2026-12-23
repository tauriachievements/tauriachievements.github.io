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

  it('puts the hooded outlaw on Outlaws of Tauri, in any case', () => {
    expect(guildBadge({ name: 'Outlaws', realm: 'Tauri' })).toBe('outlaw');
    expect(guildBadge({ name: 'OUTLAWS', realm: 'tauri' })).toBe('outlaw');
  });

  it('puts the infinity logo on Endless of Evermoon, in any case', () => {
    expect(guildBadge({ name: 'Endless', realm: 'Evermoon' })).toBe('endless');
    expect(guildBadge({ name: 'ENDLESS', realm: 'evermoon' })).toBe('endless');
  });

  it('puts the demon head logo on Miracle of Evermoon, in any case', () => {
    expect(guildBadge({ name: 'Miracle', realm: 'Evermoon' })).toBe('miracle');
    expect(guildBadge({ name: 'MIRACLE', realm: 'evermoon' })).toBe('miracle');
  });

  it('puts the brushed E logo on The Echoes of Evermoon, in any case', () => {
    expect(guildBadge({ name: 'The Echoes', realm: 'Evermoon' })).toBe('echoes');
    expect(guildBadge({ name: 'the echoes', realm: 'evermoon' })).toBe('echoes');
  });

  it('gives a namesake on another realm, a near namesake, every other guild and no guild no badge', () => {
    expect(guildBadge({ name: 'deeznuts', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Punishers', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Outlaws', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: 'Endless', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Endless Night', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: 'Outlaw', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Tpunisher', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: 'Miracle', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Miracles', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: 'The Echoes', realm: 'Tauri' })).toBeNull();
    expect(guildBadge({ name: 'Echoes', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: 'Newcomers', realm: 'Evermoon' })).toBeNull();
    expect(guildBadge({ name: '', realm: 'Evermoon' })).toBeNull();
  });
});
