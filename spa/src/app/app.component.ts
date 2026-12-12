import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, Data, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { BackToTopButtonComponent } from './core/back-to-top-button.component';
import { isChristmasSeason } from './core/christmas';
import { GiveawayBadgeComponent } from './core/giveaway-badge.component';
import { isGiveawayRunning } from './core/giveaway';
import { markSettledImages } from './core/image-placeholders';
import { SnowfallComponent } from './core/snowfall.component';
import { UpdateBarComponent } from './core/update-bar.component';

function deepestRoute(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? deepestRoute(route.firstChild) : route;
}

@Component({
  selector: 'app-root',
  template: `
    @if (showHeader()) {
      <app-update-bar />
    }
    <router-outlet />
    @if (christmas) {
      <app-snowfall />
    }
    @if (showBackToTop()) {
      <app-back-to-top-button />
    }
    @if (showGiveaway()) {
      <app-giveaway-badge />
    }
  `,
  host: { '[class.no-header]': '!showHeader()', '[class.has-giveaway]': 'showGiveaway()' },
  imports: [RouterOutlet, UpdateBarComponent, BackToTopButtonComponent, SnowfallComponent, GiveawayBadgeComponent]
})
export class AppComponent {
  private readonly router = inject(Router);

  private readonly routeData = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      startWith(null),
      map((): Data => deepestRoute(this.router.routerState.snapshot.root).data)
    ),
    { requireSync: true }
  );

  readonly showHeader = computed(() => this.routeData()['header'] !== false);
  readonly showBackToTop = computed(() => this.routeData()['backToTop'] !== false);
  readonly christmas = isChristmasSeason(new Date());
  private readonly giveaway = isGiveawayRunning(new Date());
  readonly showGiveaway = computed(() => this.giveaway && this.showHeader());

  constructor() {
    inject(DestroyRef).onDestroy(markSettledImages(inject(DOCUMENT)));
  }
}
