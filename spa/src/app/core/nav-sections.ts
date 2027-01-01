import { Params } from '@angular/router';
import { CharacterSection, parseCharacterSegment } from './page-links';

export interface NavPage {
  readonly label: string;
  readonly tab?: string;
  readonly path: string;
  readonly queryParams?: Params;
  readonly includes?: readonly string[];
  readonly characterSection?: CharacterSection;
  readonly tag?: string;
}

export interface NavGroup {
  readonly id: string;
  readonly label: string;
  readonly pages: readonly NavPage[];
}

export interface NavSection {
  readonly id: string;
  readonly label: string;
  readonly isNew?: boolean;
  readonly pages: readonly NavPage[];
  readonly groups?: readonly NavGroup[];
}

export const DISCORD_INVITE_URL = 'https://discord.gg/JMHnDmh2bP';

export interface NavLocation {
  readonly section: NavSection;
  readonly group?: NavGroup;
  readonly page: NavPage;
}

function groupedSection(section: Omit<NavSection, 'pages' | 'groups'> & { readonly groups: readonly NavGroup[] }): NavSection {
  return { ...section, pages: section.groups.flatMap((group) => group.pages) };
}

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: 'ladder',
    label: 'Ladder',
    pages: [
      { label: 'Players', path: '/' },
      { label: 'Top gainers', tab: 'Movers', path: '/top-gainers' },
      { label: 'Played since Legion', tab: 'Playtime', path: '/played-since-legion' },
      { label: 'Compare', path: '/compare' },
      { label: 'Guild rankings', tab: 'Guilds', path: '/guilds' }
    ]
  },
  {
    id: 'achievements',
    label: 'Achievements',
    pages: [
      { label: 'Rare achievements', tab: 'Browse', path: '/rare-achievements' },
      { label: 'New rare characters', tab: 'New discoveries', path: '/new-rare-characters' }
    ]
  },
  {
    id: 'pvp',
    label: 'PvP',
    pages: [
      { label: 'Arena', path: '/arena', characterSection: 'pvp' },
      { label: 'Arena statistics', tab: 'Arena stats', path: '/arena/stats' },
      { label: 'Battlegrounds', tab: 'BG activity', path: '/battleground' },
      { label: 'Rated battlegrounds', tab: 'Rated BG', path: '/rated-battleground' }
    ]
  },
  groupedSection({
    id: 'raids',
    label: 'Raids',
    groups: [
      {
        id: 'raid-logs-rankings',
        label: 'Logs & rankings',
        pages: [
          {
            label: 'Raid logs',
            tab: 'Logs',
            path: '/raid-logs',
            includes: ['/raid-logs/boss', '/raid-logs/log', '/raid-logs/run', '/raid-logs/invalid']
          },
          {
            label: 'Guild progression',
            tab: 'Guilds',
            path: '/raid-logs/guilds',
            includes: ['/raid-logs/guild']
          },
          { label: 'Fastest clears', tab: 'Clears', path: '/raid-logs/clears' },
          {
            label: 'Character rankings',
            tab: 'Rankings',
            path: '/raid-logs/leaderboard',
            characterSection: 'raids'
          }
        ]
      },
      {
        id: 'raid-analytics',
        label: 'Analytics',
        pages: [
          {
            label: 'Raid statistics',
            tab: 'Statistics',
            path: '/raid-logs/stats',
            queryParams: { difficulty: 'mythic' }
          },
          { label: 'Tier list', path: '/raid-logs/tier-list', queryParams: { difficulty: 'mythic' } },
          {
            label: 'Damage & healing',
            tab: 'DPS & HPS',
            path: '/raid-logs/damage-healing',
            queryParams: { difficulty: 'mythic' }
          },
          {
            label: 'Talent analytics',
            tab: 'Talents',
            path: '/raid-logs/talents',
            queryParams: { difficulty: 'mythic' }
          },
          {
            label: 'Trinket analytics',
            tab: 'Trinkets',
            path: '/raid-logs/trinkets',
            queryParams: { difficulty: 'mythic' }
          },
          { label: 'Trait analytics', tab: 'Traits', path: '/raid-logs/traits' },
          { label: 'Loot analytics', tab: 'Loot', path: '/raid-logs/loot' }
        ]
      },
      {
        id: 'raid-races',
        label: 'Realm first race',
        pages: [
          { label: 'Race to Trial of Valor', tab: 'ToV race', path: '/trial-of-valor' },
          { label: 'Race to Emerald Nightmare', tab: 'EN race', path: '/emerald-nightmare' },
          { label: 'Realm first history', tab: 'History', path: '/raid-history' }
        ]
      }
    ]
  }),
  {
    id: 'mythic-plus',
    label: 'Mythic+',
    pages: [
      {
        label: 'Leaderboard',
        path: '/mythic-plus',
        includes: ['/mythic-plus/guild', '/mythic-plus/scoring'],
        characterSection: 'mythic-plus'
      },
      { label: 'Statistics', tab: 'Activity', path: '/mythic-plus/stats' },
      { label: 'Tier list', path: '/mythic-plus/tier-list' },
      { label: 'Records', path: '/mythic-plus/records' },
      { label: 'Fastest keys', tab: 'Fastest', path: '/mythic-plus/fastest' },
      { label: 'Slowest keys', tab: 'Slowest', path: '/mythic-plus/slowest' },
      { label: 'Addon', path: '/legion-key-history-addon' }
    ]
  },
  {
    id: 'realm-stats',
    label: 'Realm stats',
    pages: [
      { label: 'Realm stats', path: '/stats' }
    ]
  },
  {
    id: 'hall-of-fame',
    label: 'Hall of Fame',
    pages: [
      { label: 'Season champions', tab: 'Champions', path: '/hall-of-fame' },
      { label: 'AP chest looters', path: '/ap-chest-looters', tag: 'Archive' }
    ]
  }
];

export function findNavLocation(url: string, sections: readonly NavSection[] = NAV_SECTIONS): NavLocation | undefined {
  const path = url.split(/[?#;]/, 1)[0].replace(/\/+$/, '') || '/';
  const characterSection = characterSectionOf(path);

  for (const section of sections) {
    for (const page of section.pages) {
      const isIncluded = page.includes?.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
      const isCharacterSection = characterSection !== undefined && page.characterSection === characterSection;
      if (path === page.path || isIncluded || isCharacterSection) {
        return { section, group: section.groups?.find((group) => group.pages.includes(page)), page };
      }
    }
  }

  return undefined;
}

function characterSectionOf(path: string): string | undefined {
  const segments = path.split('/').slice(1);
  if (segments.length !== 2) {
    return undefined;
  }

  try {
    return parseCharacterSegment(decodeURIComponent(segments[0])) ? segments[1] : undefined;
  } catch {
    return undefined;
  }
}
