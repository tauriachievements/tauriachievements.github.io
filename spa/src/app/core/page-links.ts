import { realmSlug } from '../game/wow';

export function mythicPlusProfileLink(character: { readonly name: string; readonly realm: string }): string[] {
  return ['/mythic-plus', 'character', realmSlug(character.realm), character.name];
}

export function raidCharacterLink(character: { readonly name: string; readonly realm: string }): string[] {
  return ['/raid-logs', 'character', realmSlug(character.realm), character.name];
}

export function raidGuildLink(guild: { readonly name: string; readonly realm: string }): string[] {
  return ['/raid-logs', 'guild', realmSlug(guild.realm), guild.name];
}

export function raidLogLink(kill: { readonly realm: string; readonly logId: number }): Array<string | number> {
  return ['/raid-logs', 'log', realmSlug(kill.realm), kill.logId];
}

export function raidRunLink(kill: { readonly realm: string; readonly logId: number }): Array<string | number> {
  return ['/raid-logs', 'run', realmSlug(kill.realm), kill.logId];
}
