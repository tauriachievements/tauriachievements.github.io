import { describe, expect, it } from 'vitest';
import { evenScoreTiers, scoreColor } from '../../shared/score-quality';
import { GuildAnalysisPlayer } from './guild-analysis';
import { GuildScoresFile, withScores } from './guild-scores';

const MYTHIC_PLUS_TIERS = [100, 300, 600, 900, 1200, 1400];

const FILE: GuildScoresFile = {
  v: 1,
  mythicPlusTiers: MYTHIC_PLUS_TIERS,
  players: {
    Arokh: { mythicPlus: 1304.4, raid: { score: 4914, role: 'dps' } },
    Healer: { raid: { score: 6000, role: 'healer' } }
  }
};

function player(name: string): GuildAnalysisPlayer {
  return { name, race: 1, gender: 0, class: 1, playedTime: 0, achievementPoints: 0, artifactRelics: 0, artifactTraits: 0, itemLevel: 880 };
}

describe('withScores', () => {
  it('gives each member their scores, the Mythic+ one in the leaderboard\'s colours', () => {
    const [arokh] = withScores([player('Arokh')], FILE);

    expect(arokh.itemLevel).toBe(880);
    expect(arokh.mythicPlus).toEqual({ score: 1304.4, color: scoreColor(1304.4, MYTHIC_PLUS_TIERS) });
    expect(arokh.raid).toMatchObject({ score: 4914, role: 'DPS' });
  });

  it('colours the raid scores on one scale for the whole guild, whatever the role', () => {
    const scores = [6000, 5000, 4914];
    const colors = withScores([player('Tank'), player('Arokh'), player('Healer')], {
      ...FILE,
      players: {
        Arokh: FILE.players['Arokh'],
        Healer: { raid: { score: 6000, role: 'healer' } },
        Tank: { raid: { score: 5000, role: 'tank' } }
      }
    }).map(member => member.raid?.color);

    expect(colors).toEqual([5000, 4914, 6000].map(score => scoreColor(score, evenScoreTiers(scores))));
    expect(new Set(colors).size).toBe(3);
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
