import { getClassColor } from '../game/class-colors';
import { RareAchievementSummary } from './rare-achievements.types';

export interface HighlightedPlayer extends Omit<RareAchievementSummary, 'achievementNames'> {
  faction: string;
  isNewRareAchievementCharacter?: boolean;
  hasScarabLord?: boolean;
}

export type NameTone = 'scarab-lord' | 'new-rare' | 'title' | 'realm-first' | 'alliance' | 'horde';

export function factionTone(faction: string): NameTone {
  return faction === 'Horde' ? 'horde' : 'alliance';
}

export function nameHighlightClasses(player: HighlightedPlayer): string {
  const text = textTone(player);
  const line = lineTone(player);

  return [
    text && `name-text--${text}`,
    line && `name-line--${line}`,
    player.ratedBattlegroundHeroCount > 0 && `name-halo--${factionTone(player.faction)}`
  ].filter(Boolean).join(' ');
}

export function plainNameColor(player: HighlightedPlayer & { class: number }): string | undefined {
  return nameHighlightClasses(player) ? undefined : getClassColor(player.class);
}

function textTone(player: HighlightedPlayer): NameTone | undefined {
  const hasTitle = player.gladiatorTitleCount > 0;
  const hasMount = player.gladiatorMountCount > 0;
  const hasRealmFirst = player.realmFirstCount > 0;
  const tone = factionTone(player.faction);

  if (player.hasScarabLord) {
    return 'scarab-lord';
  }

  if (player.isNewRareAchievementCharacter) {
    return 'new-rare';
  }

  if (hasMount && !hasTitle && tone === 'horde') {
    return tone;
  }

  if (hasTitle || hasMount) {
    return hasRealmFirst ? 'realm-first' : hasTitle ? 'title' : tone;
  }

  return player.ratedBattlegroundHeroCount > 0 ? tone : hasRealmFirst ? 'realm-first' : undefined;
}

function lineTone(player: HighlightedPlayer): NameTone | undefined {
  if (player.hasScarabLord) {
    return 'scarab-lord';
  }

  if (player.isNewRareAchievementCharacter) {
    return 'new-rare';
  }

  if (player.gladiatorTitleCount > 0) {
    return 'title';
  }

  if (player.gladiatorMountCount > 0) {
    return factionTone(player.faction);
  }

  return player.realmFirstCount > 0 ? 'realm-first' : undefined;
}
