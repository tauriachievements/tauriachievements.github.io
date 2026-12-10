import { Routes } from '@angular/router';

export const HALL_OF_FAME_ROUTES: Routes = [
  {
    path: 'hall-of-fame',
    loadComponent: () => import('./hall-of-fame-page.component')
      .then(module => module.HallOfFamePageComponent)
  },
  {
    path: 'ap-chest-looters',
    loadComponent: () => import('./ap-chest-looters-page.component')
      .then(module => module.ApChestLootersPageComponent),
    data: { backToTop: false }
  }
];
