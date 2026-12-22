import { describe, expect, it } from 'vitest';
import { Role } from '../../game/wow';
import { MythicPlusMember, MythicPlusRun } from './mythic-plus';
import { KEY_LEVEL_FLOORS, keyLevelScope, mythicPlusImageInfo, mythicPlusTierLists, parseKeyLevel } from './mythic-plus-tier-list';

const member = (name: string, classId: number, spec: string, role: Role): MythicPlusMember =>
  ({ name, realm: 'Evermoon', class: classId, race: 1, gender: 0, spec, role });

const run = (id: string, keyLevel: number, score: number, roster: MythicPlusMember[]): MythicPlusRun =>
  ({ id, dungeon: 'hov', keyLevel, clearTimeSeconds: 1500, score, completedAt: '', affixes: [], week: 'fortified', roster });

const runs = [
  run('a', 10, 200, [member('Pashao', 12, 'Vengeance', 'tank'), member('Leaf', 11, 'Restoration', 'healer')]),
  run('b', 15, 240, [member('Bea', 6, 'Blood', 'tank'), member('Odd', 8, 'Fire', 'dps')])
];

function placed(lists: ReturnType<typeof mythicPlusTierLists>, title: string) {
  const list = lists.find(candidate => candidate.title === title)!;
  return list.rows.map(row => [row.tier.label, row.specs.map(spec => spec.name)]);
}

describe('KEY_LEVEL_FLOORS', () => {
  it('offers every key, then +5, +10, +15 and +20 and higher', () => {
    expect(KEY_LEVEL_FLOORS.map(floor => [floor.value, floor.label, floor.title])).toEqual([
      [0, 'All keys', 'Keys of every level'],
      [5, '+5', 'Keys +5 and higher'],
      [10, '+10', 'Keys +10 and higher'],
      [15, '+15', 'Keys +15 and higher'],
      [20, '+20', 'Keys +20 and higher']
    ]);
  });
});

describe('parseKeyLevel', () => {
  it('reads only the levels the switch offers, and every key otherwise', () => {
    expect(['5', '10', '15', '20'].map(parseKeyLevel)).toEqual([5, 10, 15, 20]);
    expect([null, '', '0', '7', '25', 'ten', '10.5'].map(parseKeyLevel)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('keyLevelScope', () => {
  it('says which keys a list was scored on', () => {
    expect(keyLevelScope(0)).toBe('this season');
    expect(keyLevelScope(15)).toBe('on keys +15 and higher');
  });
});

describe('mythicPlusTierLists', () => {
  const lists = mythicPlusTierLists(runs, 0);

  it("lists DPS, Heal and Tank, each spec scored on the leaderboard's player score against the best of its role", () => {
    expect(lists.map(list => [list.role, list.title, list.characterCount])).toEqual([['dps', 'DPS', 1], ['healer', 'Heal', 1], ['tank', 'Tank', 2]]);
    expect(placed(lists, 'Tank')).toEqual([
      ['S', ['Blood Death Knight']],
      ['A', []],
      ['B', ['Vengeance Demon Hunter']],
      ['C', []],
      ['F', []]
    ]);
  });

  it("names the Mythic+ score in each spec's note, and links it to the leaderboard's players of that class and spec", () => {
    const vengeance = lists[2].rows[2].specs[0];
    expect(vengeance.note).toBe('100 Mythic+ score · 83% of the best · only 1 character');
    expect(vengeance.rankingsQuery).toEqual({ view: 'players', class: 12, spec: 'Vengeance' });
  });

  it('scores only the keys at or above the minimum level', () => {
    const high = mythicPlusTierLists(runs, 15);
    expect(placed(high, 'Tank')).toEqual([['S', ['Blood Death Knight']], ['A', []], ['B', []], ['C', []], ['F', []]]);
    expect(high[2].unplayed).toContain('Vengeance Demon Hunter');
    expect(high[1].characterCount).toBe(0);
    expect(mythicPlusTierLists(runs, 20).every(list => list.characterCount === 0)).toBe(true);
  });
});

describe('mythicPlusImageInfo', () => {
  it('heads the image with the season and the keys counted, and names the file after both', () => {
    expect(mythicPlusImageInfo({ id: 'legion-s1', name: 'Season 1 - Patch 7.0.3' }, 10)).toEqual({
      kicker: 'TAURI LEGION · MYTHIC+',
      scope: 'Season 1 - Patch 7.0.3',
      tag: 'Keys +10 and higher',
      tagColor: '#f7b500',
      method: "Each spec's top 10 Mythic+ scores, averaged, each character scored on their runs as that spec.",
      fileStem: 'mythic-plus-legion-s1-plus-10'
    });
    expect(mythicPlusImageInfo({ id: 'legion-s1', name: 'Season 1' }, 0)).toMatchObject({ tag: 'All keys', fileStem: 'mythic-plus-legion-s1-all-keys' });
  });
});
