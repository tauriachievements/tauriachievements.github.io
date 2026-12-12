import { describe, expect, it } from 'vitest';
import { hasHangingNuts } from './hanging-nuts';

describe('hasHangingNuts', () => {
  it('hangs the nuts on deeznuts of Evermoon, in any case', () => {
    expect(hasHangingNuts({ name: 'deeznuts', realm: 'Evermoon' })).toBe(true);
    expect(hasHangingNuts({ name: 'DeezNuts', realm: 'Evermoon' })).toBe(true);
  });

  it('leaves a namesake on another realm, every other guild and no guild without them', () => {
    expect(hasHangingNuts({ name: 'deeznuts', realm: 'Tauri' })).toBe(false);
    expect(hasHangingNuts({ name: 'Miracle', realm: 'Evermoon' })).toBe(false);
    expect(hasHangingNuts({ name: '', realm: 'Evermoon' })).toBe(false);
  });
});
