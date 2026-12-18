import { Routes } from '@angular/router';
import { characterMatcher } from '../../core/page-links';

export const CHARACTER_ROUTES: Routes = [
  {
    matcher: characterMatcher(),
    loadComponent: () => import('./character-overview-page.component')
      .then(module => module.CharacterOverviewPageComponent)
  }
];
