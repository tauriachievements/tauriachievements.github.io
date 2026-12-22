import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ParamMap, RouterLink } from '@angular/router';
import { of, switchMap, tap } from 'rxjs';
import { MythicPlusIndex, MythicPlusRun, exportedAt } from './mythic-plus';
import { KEY_LEVEL_FLOORS, keyLevelScope, mythicPlusImageInfo, mythicPlusTierLists, parseKeyLevel } from './mythic-plus-tier-list';
import { chosenSeason, seasonChoices, seasonParam } from './mythic-plus-seasons';
import { MythicPlusDataService, mythicPlusLoadError } from './mythic-plus-data.service';
import { MythicPlusSeasonSwitchComponent } from './mythic-plus-season-switch.component';
import { MythicPlusSeasonWaitingComponent } from './mythic-plus-season-waiting.component';
import { SPEC_TOP_SCORES } from '../../shared/spec-charts/spec-performance';
import { FEW_PLAYERS, describeTiers } from '../../shared/tier-list/tier-list';
import { SpecTierListComponent } from '../../shared/tier-list/spec-tier-list.component';
import { TierListDownloadComponent } from '../../shared/tier-list/tier-list-download.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { GlideDirective } from '../../shared/motion/glide.directive';
import { LoadStateComponent } from '../../shared/load-state.component';
import { injectQueryParamMap, injectReplaceUrl } from '../../core/url-state';
import { setPageHeader } from '../../core/page-header';

@Component({
  selector: 'app-mythic-plus-tier-list-page',
  imports: [
    RouterLink,
    MythicPlusSeasonSwitchComponent,
    MythicPlusSeasonWaitingComponent,
    SpecTierListComponent,
    TierListDownloadComponent,
    GlideDirective,
    LoadStateComponent
  ],
  templateUrl: './mythic-plus-tier-list-page.component.html',
  styleUrl: './mythic-plus-tier-list-page.component.scss',
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusTierListPageComponent implements OnInit {
  private readonly mythicPlusData = inject(MythicPlusDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly replaceUrl = injectReplaceUrl();
  private readonly queryParamMap = injectQueryParamMap();

  readonly keyFloors = KEY_LEVEL_FLOORS;
  readonly topScores = SPEC_TOP_SCORES;
  readonly fewPlayers = FEW_PLAYERS;
  readonly tierRule = describeTiers();

  readonly index = signal<MythicPlusIndex | undefined>(undefined);
  readonly lastEdited = computed(() => exportedAt(this.index()));
  readonly runs = signal<readonly MythicPlusRun[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly level = signal(0);
  private readonly seasonId = signal<string | undefined>(undefined);
  private runsLoaded = false;

  readonly seasons = computed(() => seasonChoices(this.index()?.season));
  readonly season = computed(() => chosenSeason(this.seasons(), this.seasonId()));
  readonly upcomingSeason = computed(() => this.season()?.upcoming ? this.season() : undefined);

  readonly tierLists = computed(() => mythicPlusTierLists(this.runs(), this.level()));
  readonly hasScores = computed(() => this.tierLists().some(list => list.characterCount > 0));
  readonly scope = computed(() => keyLevelScope(this.level()));
  readonly imageInfo = computed(() => {
    const season = this.season();
    return season && !season.upcoming ? mythicPlusImageInfo(season, this.level()) : undefined;
  });

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    this.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.applyUrl(params));
  }

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.mythicPlusData.index()
      .pipe(
        tap(index => this.index.set(index)),
        switchMap(() => this.upcomingSeason() ? of(undefined) : this.mythicPlusData.season()),
        takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: season => {
          if (season) {
            this.index.set(season.index);
            this.runs.set(season.runs);
            this.runsLoaded = true;
          }
          this.isLoading.set(false);
        },
        error: error => {
          console.error('Failed to load the Mythic+ tier list:', error);
          this.loadError.set(mythicPlusLoadError(error));
          this.isLoading.set(false);
        }
      });
  }

  setLevel(level: number): void {
    if (level === this.level()) {
      return;
    }

    this.level.set(level);
    this.writeUrl();
  }

  pickSeason(seasonId: string): void {
    if (seasonId === this.season()?.id) {
      return;
    }

    this.seasonId.set(seasonId);
    this.writeUrl();
    this.loadRunsIfNeeded();
  }

  private applyUrl(params: ParamMap): void {
    this.seasonId.set(params.get('season') ?? undefined);
    this.level.set(parseKeyLevel(params.get('level')));
    this.loadRunsIfNeeded();
  }

  private loadRunsIfNeeded(): void {
    if (this.index() && !this.isLoading() && !this.upcomingSeason() && !this.runsLoaded) {
      this.loadData();
    }
  }

  private writeUrl(): void {
    this.replaceUrl({ season: seasonParam(this.season()), level: this.level() || null });
  }
}
