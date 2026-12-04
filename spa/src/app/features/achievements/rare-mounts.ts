import { HttpErrorResponse } from '@angular/common/http';
import { OwnerIdentity, RareItem, RareItemCharacter, characterCount, ownerIdentity } from './rare-items';

export const RARE_MOUNTS_VERSION = 1;

export interface RareMountsFile {
  readonly version: number;
  readonly generatedAt: string;
  readonly items: ReadonlyArray<RareItem>;
  readonly characters: ReadonlyArray<RareItemCharacter>;
}

export interface RareMountOwner extends OwnerIdentity {
  readonly character: RareItemCharacter;
}

export interface RareMountGroup {
  readonly id: number;
  readonly name: string;
  readonly anchor: string;
  readonly count: number;
  readonly countLabel: string;
  readonly owners: ReadonlyArray<RareMountOwner>;
}

export interface RareMountsView {
  readonly scannedAt: Date;
  readonly ownerCount: string;
  readonly groups: ReadonlyArray<RareMountGroup>;
}

export function rareMountsView(file: RareMountsFile): RareMountsView {
  if (file.version !== RARE_MOUNTS_VERSION) {
    throw new Error(`Unsupported rare mounts version ${file.version}.`);
  }

  const owners = file.characters
    .map(character => ({ ...ownerIdentity(character), character }))
    .sort(compareOwners);
  const listed = new Set(file.items.map(item => item.id));
  const groups = file.items.map(item => {
    const itemOwners = owners.filter(row => row.character.items.some(owned => owned.id === item.id));
    return {
      id: item.id,
      name: item.name,
      anchor: `mount-${item.id}`,
      count: itemOwners.length,
      countLabel: characterCount(itemOwners.length),
      owners: itemOwners
    };
  });
  const ownerCount = owners.filter(row => row.character.items.some(owned => listed.has(owned.id))).length;

  return { scannedAt: new Date(file.generatedAt), ownerCount: characterCount(ownerCount), groups };
}

export function isNotScannedYet(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}

function compareOwners(left: RareMountOwner, right: RareMountOwner): number {
  return left.character.name.localeCompare(right.character.name)
    || left.character.realm.localeCompare(right.character.realm);
}
