import { describe, expect, it } from 'vitest';
import { scoreColor } from '../../shared/score-quality';
import { GuildAnalysisPlayer } from './guild-analysis';
import { GuildScoresFile, RosterRaidScore, compareRaidScores, withScores } from './guild-scores';

const MYTHIC_PLUS_TIERS = [100, 300, 600, 900, 1200, 1400];
const MYTHIC_DPS_TIERS = [500, 2000, 3000, 4000, 5000, 6000];

const FILE: GuildScoresFile = {
  v: 1,
  mythicPlusTiers: MYTHIC_PLUS_TIERS,
  difficulties: [
    { slug: 'mythic', name: 'Mythic', shortName: 'M', tiers: { dps: MYTHIC_DPS_TIERS } },
    { slug: 'heroic', name: 'Heroic', shortName: 'HC', tiers: {} }
  ],
  players: {
    Arokh: { mythicPlus: 1304.4, raid: { score: 4914, difficulty: 'mythic', role: 'dps' } },
    Healer: { raid: { score: 6000, difficulty: 'heroic', role: 'healer' } },
    Odd: { raid: { score: 10, difficulty: 'raid-finder', role: 'dps' } }
  }
};

function player(name: string): GuildAnalysisPlayer {
  return { name, race: 1, gender: 0, class: 1, playedTime: 0, achievementPoints: 0, artifactRelics: 0, artifactTraits: 0, itemLevel: 880 };
}

describe('withScores', () => {
  it('gives each member their scores in the leaderboards\' colours', () => {
    const [arokh] = withScores([player('Arokh')], FILE);

    expect(arokh.itemLevel).toBe(880);
    expect(arokh.mythicPlus).toEqual({ score: 1304.4, color: scoreColor(1304.4, MYTHIC_PLUS_TIERS) });
    expect(arokh.raid).toEqual({
      score: 4914,
      color: scoreColor(4914, MYTHIC_DPS_TIERS),
      shortName: 'M',
      label: 'Mythic DPS',
      difficultyPlace: 0
    });
  });

  it('leaves a score out for a member without one, and for a difficulty the file doesn\'t list', () => {
    const [healer, nobody, odd] = withScores([player('Healer'), player('Nobody'), player('Odd')], FILE);

    expect(healer.mythicPlus).toBeUndefined();
    expect(healer.raid?.label).toBe('Heroic Healer');
    expect(nobody).toEqual(player('Nobody'));
    expect(odd.raid).toBeUndefined();
  });

  it('keeps the roster without scores when their file didn\'t load', () => {
    expect(withScores([player('Arokh')], null)).toEqual([player('Arokh')]);
  });
});

describe('compareRaidScores', () => {
  const raid = (difficultyPlace: number, score: number): RosterRaidScore =>
    ({ difficultyPlace, score, color: '', shortName: '', label: '' });

  it('puts any score on a harder difficulty above every score on an easier one', () => {
    const ordered = [raid(1, 6000), raid(0, 500), raid(0, 4000), raid(2, 6969)].sort(compareRaidScores);

    expect(ordered.map(entry => [entry.difficultyPlace, entry.score])).toEqual([[2, 6969], [1, 6000], [0, 500], [0, 4000]]);
  });
});
