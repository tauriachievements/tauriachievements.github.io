import { describe, expect, it } from 'vitest';
import { mythicPlusProfileLink, raidCharacterLink, raidGuildLink, raidLogLink, raidRunLink } from './page-links';

describe('mythicPlusProfileLink', () => {
  it('builds the profile path from the realm slug and the name as it is', () => {
    expect(mythicPlusProfileLink({ name: 'Táncoslány', realm: 'Tauri' }))
      .toEqual(['/mythic-plus', 'character', 'tauri', 'Táncoslány']);
    expect(mythicPlusProfileLink({ name: 'Stronoff', realm: 'WoD' })[2]).toBe('wod');
  });
});

describe('raidCharacterLink', () => {
  it('builds the raid character path from the realm slug and the name as it is', () => {
    expect(raidCharacterLink({ name: 'Sósa', realm: 'Evermoon' }))
      .toEqual(['/raid-logs', 'character', 'evermoon', 'Sósa']);
    expect(raidCharacterLink({ name: 'Stronoff', realm: 'WoD' })[2]).toBe('wod');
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
