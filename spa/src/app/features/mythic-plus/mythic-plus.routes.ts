import { Routes } from '@angular/router';
import { FASTEST_KEYS, SLOWEST_KEYS } from './mythic-plus-key-lists';
import { characterMatcher, legacyCharacterRedirect } from '../../core/page-links';

export const MYTHIC_PLUS_ROUTES: Routes = [
  {
    path: 'mythic-plus',
    loadComponent: () => import('./mythic-plus-page.component')
      .then(module => module.MythicPlusPageComponent)
  },
  {
    path: 'mythic-plus/scoring',
    loadComponent: () => import('./mythic-plus-scoring-page.component')
      .then(module => module.MythicPlusScoringPageComponent)
  },
  {
    path: 'mythic-plus/stats',
    loadComponent: () => import('./mythic-plus-stats-page.component')
      .then(module => module.MythicPlusStatsPageComponent)
  },
  {
    path: 'mythic-plus/tier-list',
    loadComponent: () => import('./mythic-plus-tier-list-page.component')
      .then(module => module.MythicPlusTierListPageComponent)
  },
  {
    path: 'mythic-plus/records',
    loadComponent: () => import('./mythic-plus-records-page.component')
      .then(module => module.MythicPlusRecordsPageComponent)
  },
  {
    path: 'mythic-plus/fastest',
    data: { list: FASTEST_KEYS },
    loadComponent: () => import('./mythic-plus-key-times-page.component')
      .then(module => module.MythicPlusKeyTimesPageComponent)
  },
  {
    path: 'mythic-plus/slowest',
    data: { list: SLOWEST_KEYS },
    loadComponent: () => import('./mythic-plus-key-times-page.component')
      .then(module => module.MythicPlusKeyTimesPageComponent)
  },
  {
    path: 'mythic-plus/invalid',
    loadComponent: () => import('./mythic-plus-invalid-page.component')
      .then(module => module.MythicPlusInvalidPageComponent)
  },
  {
    path: 'mythic-plus/compare',
    redirectTo: 'mythic-plus',
    pathMatch: 'full'
  },
  {
    matcher: characterMatcher('mythic-plus'),
    loadComponent: () => import('./mythic-plus-profile-page.component')
      .then(module => module.MythicPlusProfilePageComponent)
  },
  {
    path: 'mythic-plus/character/:realm/:name',
    redirectTo: legacyCharacterRedirect('mythic-plus')
  },
  {
    path: 'mythic-plus/guild/:realm/:guild',
    loadComponent: () => import('./mythic-plus-guild-page.component')
      .then(module => module.MythicPlusGuildPageComponent)
  },
  {
    path: 'legion-key-history-addon',
    loadComponent: () => import('./legion-key-history-page.component')
      .then(module => module.LegionKeyHistoryPageComponent)
  }
];
