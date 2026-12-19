import { describe, expect, it } from 'vitest';
import { characterHash, fnv1a } from './fnv1a';

describe('fnv1a', () => {
  it('hashes with FNV-1a, as the build scripts do', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
  });
});

describe('characterHash', () => {
  it('hashes the realm and the name in lower case, so any spelling of the name finds the same file', () => {
    expect(characterHash('Evermoon', 'Diaara')).toBe(fnv1a('Evermoon/diaara'));
    expect(characterHash('Evermoon', 'DIAARA')).toBe(characterHash('Evermoon', 'diaara'));
  });
});
