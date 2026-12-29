import { Routes } from '@angular/router';
import { characterMatcher, legacyCharacterRedirect } from '../../core/page-links';
import { EMERALD_NIGHTMARE_RACE, TRIAL_OF_VALOR_RACE } from './raid-races';

export const RAIDS_ROUTES: Routes = [
  {
    path: 'raid-logs',
    loadComponent: () => import('./raid-logs-page.component')
      .then(module => module.RaidLogsPageComponent)
  },
  {
    path: 'raid-logs/guilds',
    loadComponent: () => import('./raid-logs-progression-page.component')
      .then(module => module.RaidLogsProgressionPageComponent)
  },
  {
    path: 'raid-logs/clears',
    loadComponent: () => import('./raid-logs-clears-page.component')
      .then(module => module.RaidLogsClearsPageComponent)
  },
  {
    path: 'raid-logs/stats',
    loadComponent: () => import('./raid-logs-stats-page.component')
      .then(module => module.RaidLogsStatsPageComponent)
  },
  {
    path: 'raid-logs/tier-list',
    loadComponent: () => import('./raid-logs-tier-list-page.component')
      .then(module => module.RaidLogsTierListPageComponent)
  },
  {
    path: 'raid-logs/damage-healing',
    loadComponent: () => import('./raid-logs-output-page.component')
      .then(module => module.RaidLogsOutputPageComponent)
  },
  {
    path: 'raid-logs/talents',
    loadComponent: () => import('./raid-logs-talents-page.component')
      .then(module => module.RaidLogsTalentsPageComponent)
  },
  {
    path: 'raid-logs/trinkets',
    loadComponent: () => import('./raid-logs-trinkets-page.component')
      .then(module => module.RaidLogsTrinketsPageComponent)
  },
  {
    path: 'raid-logs/traits',
    loadComponent: () => import('./raid-logs-traits-page.component')
      .then(module => module.RaidLogsTraitsPageComponent)
  },
  {
    path: 'raid-logs/loot',
    loadComponent: () => import('./raid-logs-loot-page.component')
      .then(module => module.RaidLogsLootPageComponent)
  },
  {
    path: 'raid-logs/leaderboard',
    loadComponent: () => import('./raid-logs-leaderboard-page.component')
      .then(module => module.RaidLogsLeaderboardPageComponent)
  },
  {
    path: 'raid-logs/invalid',
    loadComponent: () => import('./raid-logs-invalid-page.component')
      .then(module => module.RaidLogsInvalidPageComponent)
  },
  {
    path: 'raid-logs/boss/:boss',

    loadComponent: () => import('./raid-logs-boss-page.component')
      .then(module => module.RaidLogsBossPageComponent)
  },
  {
    path: 'raid-logs/log/:realm/:id',
    loadComponent: () => import('./raid-log-page.component')
      .then(module => module.RaidLogPageComponent)
  },
  {
    path: 'raid-logs/run/:realm/:id',
    loadComponent: () => import('./raid-full-run-page.component')
      .then(module => module.RaidFullRunPageComponent)
  },
  {
    path: 'raid-logs/guild/:realm/:name',
    loadComponent: () => import('./raid-logs-guild-page.component')
      .then(module => module.RaidLogsGuildPageComponent)
  },
  {
    matcher: characterMatcher('raids'),
    loadComponent: () => import('./raid-logs-character-page.component')
      .then(module => module.RaidLogsCharacterPageComponent)
  },
  {
    path: 'raid-logs/character/:realm/:name',
    redirectTo: legacyCharacterRedirect('raids')
  },
  {
    path: 'emerald-nightmare',
    loadComponent: () => import('./raid-race-page.component')
      .then(module => module.RaidRacePageComponent),
    data: { race: EMERALD_NIGHTMARE_RACE }
  },
  {
    path: 'trial-of-valor',
    loadComponent: () => import('./raid-race-page.component')
      .then(module => module.RaidRacePageComponent),
    data: { race: TRIAL_OF_VALOR_RACE }
  },
  {
    path: 'raid-history',
    loadComponent: () => import('./guild-realm-firsts-page.component')
      .then(module => module.GuildRealmFirstsPageComponent)
  },
  {
    path: 'guild-realm-firsts',
    redirectTo: 'raid-history',
    pathMatch: 'full'
  }
];
