import { describe, expect, it } from 'vitest';
import { scoreColor } from '../../shared/score-quality';
import { GuildAnalysisPlayer } from './guild-analysis';
import { GuildScoresFile, withScores } from './guild-scores';

const MYTHIC_PLUS_TIERS = [100, 300, 600, 900, 1200, 1400];
const MYTHIC_DPS_TIERS = [500, 2000, 3000, 4000, 5000, 6000];

const FILE: GuildScoresFile = {
  v: 1,
  mythicPlusTiers: MYTHIC_PLUS_TIERS,
  raidTiers: { dps: MYTHIC_DPS_TIERS },
  players: {
    Arokh: { mythicPlus: 1304.4, raid: { score: 4914, role: 'dps' } },
    Healer: { raid: { score: 6000, role: 'healer' } }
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
    expect(arokh.raid).toEqual({ score: 4914, color: scoreColor(4914, MYTHIC_DPS_TIERS), role: 'DPS' });
  });

  it('leaves a score out for a member without one', () => {
    const [healer, nobody] = withScores([player('Healer'), player('Nobody')], FILE);

    expect(healer.mythicPlus).toBeUndefined();
    expect(healer.raid?.role).toBe('Healer');
    expect(nobody).toEqual(player('Nobody'));
  });

  it('keeps the roster without scores when their file didn\'t load', () => {
    expect(withScores([player('Arokh')], null)).toEqual([player('Arokh')]);
  });
});
