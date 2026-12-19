import { inject } from '@angular/core';
import { RedirectFunction, Router, UrlMatcher, UrlSegment } from '@angular/router';
import { REALMS, realmSlug } from '../game/wow';

export type CharacterSection = 'raids' | 'mythic-plus' | 'pvp';

interface CharacterName {
  readonly name: string;
  readonly realm: string;
}

export function characterSegment(character: CharacterName): string {
  return `${character.name.toLowerCase()}-${realmSlug(character.realm)}`;
}

export function parseCharacterSegment(segment: string): { name: string; realm: string } | undefined {
  const parts = segment.split('-');
  if (parts.length !== 2) {
    return undefined;
  }

  const [name, realm] = [parts[0].toLowerCase(), parts[1].toLowerCase()];
  if (!name || !REALMS.some(known => realmSlug(known) === realm)) {
    return undefined;
  }

  return { name: capitalized(name), realm };
}

function capitalized(name: string): string {
  const first = name.charAt(0);
  const upper = first.toUpperCase();
  return (upper.length === 1 ? upper : first) + name.slice(1);
}

export function characterLink(character: CharacterName, section?: CharacterSection): string[] {
  const path = `/${characterSegment(character)}`;
  return section ? [path, section] : [path];
}

export function characterMatcher(section?: CharacterSection): UrlMatcher {
  return (segments: UrlSegment[]) => {
    const length = section ? 2 : 1;
    const character = segments[0] && parseCharacterSegment(segments[0].path);
    if (!character || segments.length !== length || (section && segments[1].path !== section)) {
      return null;
    }

    return {
      consumed: segments,
      posParams: {
        name: new UrlSegment(character.name, {}),
        realm: new UrlSegment(character.realm, {}),
        character: segments[0]
      }
    };
  };
}

export function legacyCharacterRedirect(section: CharacterSection): RedirectFunction {
  return ({ params, queryParams, fragment }) => inject(Router).createUrlTree(
    characterLink({ name: params['name'] ?? '', realm: params['realm'] ?? '' }, section),
    { queryParams, fragment: fragment ?? undefined }
  );
}

export function mythicPlusProfileLink(character: CharacterName): string[] {
  return characterLink(character, 'mythic-plus');
}

export function raidCharacterLink(character: CharacterName): string[] {
  return characterLink(character, 'raids');
}

export function raidGuildLink(guild: CharacterName): string[] {
  return ['/raid-logs', 'guild', realmSlug(guild.realm), guild.name];
}

export function raidLogLink(kill: { readonly realm: string; readonly logId: number }): Array<string | number> {
  return ['/raid-logs', 'log', realmSlug(kill.realm), kill.logId];
}

export function raidRunLink(kill: { readonly realm: string; readonly logId: number }): Array<string | number> {
  return ['/raid-logs', 'run', realmSlug(kill.realm), kill.logId];
}
