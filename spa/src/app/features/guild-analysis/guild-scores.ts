import { ROLE_FILTER_LABELS, Role } from '../../game/wow';
import { scoreColor } from '../../shared/score-quality';
import { GuildAnalysisPlayer } from './guild-analysis';

export interface GuildScoresFile {
  readonly v: number;
  readonly mythicPlusTiers?: readonly number[];
  readonly difficulties: readonly GuildScoresDifficulty[];
  readonly players: Readonly<Record<string, GuildMemberScores>>;
}

export interface GuildScoresDifficulty {
  readonly slug: string;
  readonly name: string;
  readonly shortName: string;
  readonly tiers: Partial<Readonly<Record<Role, readonly number[]>>>;
}

export interface GuildMemberScores {
  readonly mythicPlus?: number;
  readonly raid?: { readonly score: number; readonly difficulty: string; readonly role: Role };
}

export interface RosterScore {
  readonly score: number;
  readonly color: string;
}

export interface RosterRaidScore extends RosterScore {
  readonly shortName: string;
  readonly label: string;
  readonly difficultyPlace: number;
}

export interface RosterPlayer extends GuildAnalysisPlayer {
  readonly mythicPlus?: RosterScore;
  readonly raid?: RosterRaidScore;
}

export function withScores(players: readonly GuildAnalysisPlayer[], file: GuildScoresFile | null | undefined): RosterPlayer[] {
  return players.map(player => {
    const scores = file?.players[player.name];
    return file && scores
      ? { ...player, mythicPlus: mythicPlusScore(file, scores), raid: raidScore(file, scores) }
      : player;
  });
}

export function compareRaidScores(left: RosterRaidScore, right: RosterRaidScore): number {
  return right.difficultyPlace - left.difficultyPlace || left.score - right.score;
}

function mythicPlusScore(file: GuildScoresFile, { mythicPlus }: GuildMemberScores): RosterScore | undefined {
  return mythicPlus === undefined
    ? undefined
    : { score: mythicPlus, color: scoreColor(mythicPlus, file.mythicPlusTiers) };
}

function raidScore(file: GuildScoresFile, { raid }: GuildMemberScores): RosterRaidScore | undefined {
  const difficultyPlace = file.difficulties.findIndex(difficulty => difficulty.slug === raid?.difficulty);
  if (!raid || difficultyPlace === -1) {
    return undefined;
  }

  const difficulty = file.difficulties[difficultyPlace];
  return {
    score: raid.score,
    color: scoreColor(raid.score, difficulty.tiers[raid.role]),
    shortName: difficulty.shortName,
    label: `${difficulty.name} ${ROLE_FILTER_LABELS[raid.role]}`,
    difficultyPlace
  };
}
