import { Routes } from '@angular/router';

export const CHRISTMAS_GIVEAWAY_ROUTES: Routes = [
  {
    path: 'christmas-giveaway',
    loadComponent: () => import('./christmas-giveaway-page.component')
      .then(module => module.ChristmasGiveawayPageComponent)
  }
];
