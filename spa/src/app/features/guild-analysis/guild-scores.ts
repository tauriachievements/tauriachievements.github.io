import { ROLE_FILTER_LABELS, Role } from '../../game/wow';
import { scoreColor } from '../../shared/score-quality';
import { GuildAnalysisPlayer } from './guild-analysis';

export interface GuildScoresFile {
  readonly v: number;
  readonly mythicPlusTiers?: readonly number[];
  readonly raidTiers: Partial<Readonly<Record<Role, readonly number[]>>>;
  readonly players: Readonly<Record<string, GuildMemberScores>>;
}

export interface GuildMemberScores {
  readonly mythicPlus?: number;
  readonly raid?: { readonly score: number; readonly role: Role };
}

export interface RosterScore {
  readonly score: number;
  readonly color: string;
}

export interface RosterRaidScore extends RosterScore {
  readonly role: string;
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

function mythicPlusScore(file: GuildScoresFile, { mythicPlus }: GuildMemberScores): RosterScore | undefined {
  return mythicPlus === undefined
    ? undefined
    : { score: mythicPlus, color: scoreColor(mythicPlus, file.mythicPlusTiers) };
}

function raidScore(file: GuildScoresFile, { raid }: GuildMemberScores): RosterRaidScore | undefined {
  return raid && {
    score: raid.score,
    color: scoreColor(raid.score, file.raidTiers[raid.role]),
    role: ROLE_FILTER_LABELS[raid.role]
  };
}
