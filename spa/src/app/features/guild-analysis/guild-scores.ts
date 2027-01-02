import { ROLE_FILTER_LABELS, Role } from '../../game/wow';
import { evenScoreTiers, scoreColor } from '../../shared/score-quality';
import { GuildAnalysisPlayer } from './guild-analysis';

export interface GuildScoresFile {
  readonly v: number;
  readonly mythicPlusTiers?: readonly number[];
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
  if (!file) {
    return [...players];
  }

  const raidTiers = evenScoreTiers(players.map(player => file.players[player.name]?.raid?.score ?? 0));
  return players.map(player => {
    const scores = file.players[player.name];
    return scores
      ? { ...player, mythicPlus: mythicPlusScore(scores, file.mythicPlusTiers), raid: raidScore(scores, raidTiers) }
      : player;
  });
}

function mythicPlusScore({ mythicPlus }: GuildMemberScores, tiers: readonly number[] | undefined): RosterScore | undefined {
  return mythicPlus === undefined
    ? undefined
    : { score: mythicPlus, color: scoreColor(mythicPlus, tiers) };
}

function raidScore({ raid }: GuildMemberScores, tiers: readonly number[] | undefined): RosterRaidScore | undefined {
  return raid && {
    score: raid.score,
    color: scoreColor(raid.score, tiers),
    role: ROLE_FILTER_LABELS[raid.role]
  };
}
