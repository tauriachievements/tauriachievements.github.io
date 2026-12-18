import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, UrlSegment, UrlSegmentGroup, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import {
  CharacterSection,
  characterLink,
  characterMatcher,
  characterSegment,
  legacyCharacterRedirect,
  mythicPlusProfileLink,
  parseCharacterSegment,
  raidCharacterLink,
  raidGuildLink,
  raidLogLink,
  raidRunLink
} from './page-links';

function match(paths: string[], section?: CharacterSection) {
  const segments = paths.map(path => new UrlSegment(path, {}));
  const result = characterMatcher(section)(segments, new UrlSegmentGroup(segments, {}), {} as Route);
  return result && {
    consumed: result.consumed.map(segment => segment.path),
    params: Object.fromEntries(Object.entries(result.posParams ?? {}).map(([key, segment]) => [key, segment.path]))
  };
}

describe('characterSegment', () => {
  it('writes the name and the realm slug in lower case, joined by a hyphen', () => {
    expect(characterSegment({ name: 'Xyhop', realm: 'Evermoon' })).toBe('xyhop-evermoon');
    expect(characterSegment({ name: 'Sósa', realm: 'WoD' })).toBe('sósa-wod');
  });
});

describe('parseCharacterSegment', () => {
  it('splits on the last hyphen and gives the name its capital back', () => {
    expect(parseCharacterSegment('xyhop-evermoon')).toEqual({ name: 'Xyhop', realm: 'evermoon' });
    expect(parseCharacterSegment('sósa-tauri')).toEqual({ name: 'Sósa', realm: 'tauri' });
    expect(parseCharacterSegment('ÁRNYÉK-WoD')).toEqual({ name: 'Árnyék', realm: 'wod' });
    expect(parseCharacterSegment('ßehro-evermoon')).toEqual({ name: 'ßehro', realm: 'evermoon' });
  });

  it('refuses anything that is not a name and a known realm', () => {
    expect(parseCharacterSegment('stats')).toBeUndefined();
    expect(parseCharacterSegment('raid-logs')).toBeUndefined();
    expect(parseCharacterSegment('-evermoon')).toBeUndefined();
    expect(parseCharacterSegment('two-words-evermoon')).toBeUndefined();
    expect(parseCharacterSegment('punishers-0f8d2c1e-6b1a-4c3e-9e57-2d1f0a9b7c11')).toBeUndefined();
  });
});

describe('characterLink', () => {
  it('opens the overview, or one section of the profile', () => {
    expect(characterLink({ name: 'Xyhop', realm: 'Evermoon' })).toEqual(['/xyhop-evermoon']);
    expect(characterLink({ name: 'Xyhop', realm: 'Evermoon' }, 'pvp')).toEqual(['/xyhop-evermoon', 'pvp']);
  });
});

describe('characterMatcher', () => {
  it('matches the overview on one segment only', () => {
    expect(match(['xyhop-evermoon'])).toEqual({ consumed: ['xyhop-evermoon'], params: { name: 'Xyhop', realm: 'evermoon', character: 'xyhop-evermoon' } });
    expect(match(['xyhop-evermoon', 'raids'])).toBeNull();
    expect(match(['stats'])).toBeNull();
  });

  it('matches a section on the character and the section', () => {
    expect(match(['xyhop-evermoon', 'raids'], 'raids'))
      .toEqual({ consumed: ['xyhop-evermoon', 'raids'], params: { name: 'Xyhop', realm: 'evermoon', character: 'xyhop-evermoon' } });
    expect(match(['xyhop-evermoon', 'pvp'], 'raids')).toBeNull();
    expect(match(['xyhop-evermoon'], 'raids')).toBeNull();
    expect(match(['xyhop-evermoon', 'raids', 'more'], 'raids')).toBeNull();
  });
});

@Component({ template: '' })
class SectionStub {}

describe('legacyCharacterRedirect', () => {
  it('moves an old character address to its section of the profile and keeps the query', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([
        { path: 'raid-logs/character/:realm/:name', redirectTo: legacyCharacterRedirect('raids') },
        { matcher: characterMatcher('raids'), component: SectionStub }
      ])]
    });
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/raid-logs/character/Evermoon/Sósa?difficulty=mythic&metric=hps#top');

    expect(TestBed.inject(Location).path(true)).toBe('/s%C3%B3sa-evermoon/raids?difficulty=mythic&metric=hps#top');
  });
});

describe('mythicPlusProfileLink', () => {
  it('opens the Mythic+ section of the profile', () => {
    expect(mythicPlusProfileLink({ name: 'Táncoslány', realm: 'Tauri' })).toEqual(['/táncoslány-tauri', 'mythic-plus']);
  });
});

describe('raidCharacterLink', () => {
  it('opens the Raids section of the profile', () => {
    expect(raidCharacterLink({ name: 'Stronoff', realm: 'WoD' })).toEqual(['/stronoff-wod', 'raids']);
  });
});

describe('raidGuildLink', () => {
  it('builds the raid guild path from the realm slug and the name as it is', () => {
    expect(raidGuildLink({ name: 'Cara Máxima', realm: 'Evermoon' })).toEqual(['/raid-logs', 'guild', 'evermoon', 'Cara Máxima']);
  });
});

describe('raidLogLink', () => {
  it('links a log by its realm and id', () => {
    expect(raidLogLink({ realm: 'WoD', logId: 283007 })).toEqual(['/raid-logs', 'log', 'wod', 283007]);
  });
});

describe('raidRunLink', () => {
  it('links a full run by the realm and id of its last kill', () => {
    expect(raidRunLink({ realm: 'WoD', logId: 283007 })).toEqual(['/raid-logs', 'run', 'wod', 283007]);
  });
});
