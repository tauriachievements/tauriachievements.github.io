import { mythicPlusProfileLink, raidCharacterLink } from '../../core/page-links';
import { getArmoryUrl } from '../../game/armory';
import { getSpecArtPath } from '../../game/classIconHelper';
import { CLASS_NAMES, Role } from '../../game/wow';
import { LEGION_SPECS, LegionSpec, specById } from '../../game/wow-specs';
import { FilterDropdownOption } from '../../shared/filter-dropdown.types';

export const HALL_OF_FAME_FILE = 'assets/data/hall-of-fame.snapshot.json';

export interface ChampionEntry {
  name: string;
  realm: string;
  guild: string;
  classId: number;
  score: number;
}

export interface SpecChampionsEntry {
  spec: number;
  champions: ChampionEntry[];
}

export interface ArenaHolderEntry {
  name: string;
  realm: string;
  guild: string;
  classId: number;
  spec: number;
  rating: number;
  wins: number;
  games: number;
}

export interface ArenaTitleEntry {
  bracket: '2v2' | '3v3';
  title: string;
  holders: ArenaHolderEntry[];
}

export interface HallOfFameRaid {
  name: string;
  difficulty: string;
  specOrder: number[];
  champions: SpecChampionsEntry[];
}

export interface HallOfFameSeason {
  id: string;
  name: string;
  startDate: string;
  generatedAt: string;
  sealedAt?: string;
  mythicPlus: SpecChampionsEntry[];
  raid?: HallOfFameRaid;
  arena: ArenaTitleEntry[];
}

export interface HallOfFameFile {
  version: number;
  seasons: HallOfFameSeason[];
}

export interface ChampionLink {
  route?: string[];
  href?: string;
}

export interface Champion extends ChampionEntry {
  link: ChampionLink;
}

export interface SpecPlaque {
  spec: LegionSpec;
  className: string;
  art: string;
  mythicPlus: Champion[];
  raid: Champion[];
}

export interface ChampionGroup {
  role: Role;
  label: string;
  plaques: SpecPlaque[];
}

export interface ArenaHolder extends ArenaHolderEntry {
  specInfo?: LegionSpec;
  href: string;
}

export interface ArenaTitleCard {
  bracket: '2v2' | '3v3';
  title: string;
  slug: string;
  holders: ArenaHolder[];
}

const ROLE_GROUPS: ReadonlyArray<Omit<ChampionGroup, 'plaques'>> = [
  { role: 'dps', label: 'Damage' },
  { role: 'healer', label: 'Healers' },
  { role: 'tank', label: 'Tanks' }
];

export function pickSeason(file: HallOfFameFile, id: string | null): HallOfFameSeason | undefined {
  return file.seasons.find(season => season.id === id) ?? file.seasons[0];
}

export function seasonParam(file: HallOfFameFile, season: HallOfFameSeason): string | null {
  return season === file.seasons[0] ? null : season.id;
}

export function seasonOptions(file: HallOfFameFile): FilterDropdownOption[] {
  return file.seasons.map(season => ({ label: season.name, value: season.id }));
}

export function championGroups(season: HallOfFameSeason): ChampionGroup[] {
  const mythicPlus = championsBySpec(season.mythicPlus);
  const raid = championsBySpec(season.raid?.champions ?? []);
  const linked = (entries: readonly ChampionEntry[] | undefined, siteLink: (entry: ChampionEntry) => string[]): Champion[] =>
    (entries ?? []).map(entry => ({
      ...entry,
      link: season.sealedAt ? { href: getArmoryUrl(entry.name, entry.realm) } : { route: siteLink(entry) }
    }));

  return ROLE_GROUPS.map(group => ({
    ...group,
    plaques: inSpecOrder(LEGION_SPECS.filter(spec => spec.role === group.role), season.raid?.specOrder ?? []).map(spec => {
      const className = CLASS_NAMES[spec.classId];
      return {
        spec,
        className,
        art: getSpecArtPath(className, spec.spec),
        mythicPlus: linked(mythicPlus.get(spec.id), mythicPlusProfileLink),
        raid: linked(raid.get(spec.id), raidCharacterLink)
      };
    })
  }));
}

export function arenaTitleCards(season: HallOfFameSeason): ArenaTitleCard[] {
  return season.arena.map(({ bracket, title, holders }) => ({
    bracket,
    title,
    slug: title.toLowerCase().replace(/\s+/g, '-'),
    holders: holders.map(holder => ({
      ...holder,
      specInfo: specById(holder.spec),
      href: getArmoryUrl(holder.name, holder.realm)
    }))
  }));
}

function inSpecOrder(specs: readonly LegionSpec[], order: readonly number[]): LegionSpec[] {
  const position = (spec: LegionSpec) => {
    const index = order.indexOf(spec.id);
    return index === -1 ? order.length : index;
  };
  return [...specs].sort((a, b) => position(a) - position(b));
}

function championsBySpec(entries: readonly SpecChampionsEntry[]): ReadonlyMap<number, readonly ChampionEntry[]> {
  return new Map(entries.map(entry => [entry.spec, entry.champions]));
}
