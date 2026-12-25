import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, debounceTime, filter, map } from 'rxjs';
import { FilterBarComponent } from './filter-bar.component';
import {
  PAGE_SIZE_OPTIONS,
  SORT_OPTIONS
} from './ladder-options';
import {
  DEFAULT_LADDER_FILTER_STATE,
  areLadderFilterStatesEqual,
  parseLadderFilterState,
  toLadderQueryParams
} from './ladder-filter-state';
import { LadderPageStore } from './ladder-page.store';
import { LeaderboardTableComponent } from './leaderboard-table.component';
import { LadderFilterState, LadderSort } from './ladder.types';
import { setPageHeader } from '../../core/page-header';
import { injectQueryParamMap, injectReplaceUrl } from '../../core/url-state';
import { CLASS_OPTIONS, FACTION_OPTIONS, REALM_OPTIONS } from '../../players/player-filter-options';
import { SkeletonBlock } from '../../shared/skeleton';
import { SkeletonComponent } from '../../shared/skeleton.component';

export const SEARCH_DEBOUNCE_MS = 400;

@Component({
  selector: 'app-achievement-ladder',
  templateUrl: './ladder.component.html',
  styleUrls: ['./ladder.component.scss'],
  imports: [FilterBarComponent, LeaderboardTableComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [LadderPageStore]
})
export class AchievementLadderComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ladderPageStore = inject(LadderPageStore);
  private readonly replaceUrl = injectReplaceUrl();
  private readonly queryParamMap = injectQueryParamMap();
  private readonly searchInput$ = new Subject<void>();

  readonly sortOptions = SORT_OPTIONS;
  readonly realmOptions = REALM_OPTIONS;
  readonly factionOptions = FACTION_OPTIONS;
  readonly classOptions = CLASS_OPTIONS;
  readonly pageSizeOptions = [...PAGE_SIZE_OPTIONS];
  readonly skeleton: readonly SkeletonBlock[] = ['rows:15'];
  readonly filterState = signal<LadderFilterState>(DEFAULT_LADDER_FILTER_STATE);
  readonly currentSort = computed(() => this.filterState().sort);
  readonly currentRealm = computed(() => this.filterState().realm);
  readonly currentFaction = computed(() => this.filterState().faction);
  readonly currentClass = computed(() => this.filterState().playerClass);
  readonly pageSize = computed(() => this.filterState().pageSize);
  readonly searchText = signal('');
  readonly searchTerm = computed(() => this.filterState().search);
  readonly players = this.ladderPageStore.players;
  readonly isLoading = this.ladderPageStore.isLoading;
  readonly syncMessage = this.ladderPageStore.syncMessage;
  readonly loadError = this.ladderPageStore.loadError;
  readonly lastEdited = this.ladderPageStore.lastEdited;
  readonly hasSourcePlayers = this.ladderPageStore.hasSourcePlayers;
  readonly isAwaitingCompleteDataset = this.ladderPageStore.isAwaitingCompleteDataset;
  readonly isSearchingAllPlayers = this.ladderPageStore.isSearchingAllPlayers;
  readonly showLoadingState = computed(() =>
    (this.isLoading() && !this.hasSourcePlayers())
    || this.isAwaitingCompleteDataset()
    || (this.isSearchingAllPlayers() && this.players().length === 0));
  readonly showErrorState = computed(() => !this.isLoading() && !!this.loadError() && !this.hasSourcePlayers());
  readonly showEmptyState = computed(() => !this.showLoadingState() && !this.showErrorState() && this.players().length === 0);
  readonly showRefreshingBanner = computed(() =>
    this.isLoading() && this.hasSourcePlayers() && !this.isAwaitingCompleteDataset() && !this.isSearchingAllPlayers());
  readonly showSearchingBanner = computed(() => this.isSearchingAllPlayers() && this.players().length > 0);
  readonly searchingMessage = computed(() =>
    `Showing matches among the top ${this.ladderPageStore.loadedPlayerCount().toLocaleString('en-US')} characters. `
    + `Searching all ${this.ladderPageStore.totalPlayerCount().toLocaleString('en-US')}...`);
  readonly loadingTitle = computed(() => {
    if (this.isAwaitingCompleteDataset()) {
      return 'Loading every character...';
    }

    return this.isSearchingAllPlayers() ? 'Searching every character...' : 'Loading ladder...';
  });
  readonly loadingHint = computed(() => {
    if (this.isAwaitingCompleteDataset()) {
      return 'Filtering and the other rankings cover the whole server, so the full roster is on its way.';
    }

    return this.isSearchingAllPlayers()
      ? `No match among the top ${this.ladderPageStore.loadedPlayerCount().toLocaleString('en-US')} characters, so the rest of the server is loading.`
      : '';
  });
  readonly showErrorBanner = computed(() => !!this.loadError() && this.hasSourcePlayers());
  readonly hasSearchQuery = computed(() => this.searchTerm().trim().length > 0);
  readonly hasActiveFilters = computed(() => !!this.currentRealm() || !!this.currentFaction() || this.currentClass() !== undefined);
  readonly emptyStateTitle = computed(() => this.hasSearchQuery() ? 'No matches found' : 'No players found');
  readonly emptyStateMessage = computed(() => {
    if (this.hasSearchQuery() && this.hasActiveFilters()) {
      return 'No players or guilds match your search with the current filters.';
    }

    if (this.hasSearchQuery()) {
      return 'No players or guilds match your search.';
    }

    if (this.hasActiveFilters()) {
      return 'No players match the current filters. Try broadening them or resetting the filters.';
    }

    return 'No ladder data is available right now.';
  });
  readonly emptyStateHint = computed(() => {
    if (this.hasSearchQuery() && this.hasActiveFilters()) {
      return 'Try a different name, guild, or reset the filters.';
    }

    if (this.hasSearchQuery()) {
      return 'Try a different character name or guild.';
    }

    return '';
  });
  readonly hasNarrowingFilters = computed(() => this.hasActiveFilters() || this.hasSearchQuery());

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
  }

  ngOnInit(): void {
    this.applyFilterState(parseLadderFilterState(this.route.snapshot.queryParamMap));

    this.searchInput$.pipe(
      debounceTime(SEARCH_DEBOUNCE_MS),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(() => this.applySearch());

    this.queryParamMap.pipe(
      map((params) => parseLadderFilterState(params)),
      filter((state) => !areLadderFilterStatesEqual(state, this.filterState())),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe((state) => this.applyFilterState(state));

    this.ladderPageStore.initialize();
  }

  syncData(): void {
    void this.ladderPageStore.syncData();
  }

  setSort(sort: LadderSort): void {
    this.updateFilterState({ sort });
  }

  setRealm(realm: string | undefined): void {
    this.updateFilterState({ realm });
  }

  setFaction(faction: string | undefined): void {
    this.updateFilterState({ faction });
  }

  setClass(playerClass: number | undefined): void {
    this.updateFilterState({ playerClass });
  }

  setPageSize(pageSize: number): void {
    this.updateFilterState({ pageSize });
  }

  onSearchChange(text: string): void {
    this.searchText.set(text);
    if (text.trim() === '') {
      this.applySearch();
    }
    this.searchInput$.next();
  }

  applySearch(): void {
    const search = this.searchText().trim();
    if (search === this.filterState().search) {
      return;
    }

    const nextState = { ...this.filterState(), search };
    this.applyFilterState(nextState);
    this.replaceUrl(toLadderQueryParams(nextState));
  }

  resetFilters(): void {
    this.updateFilterState(DEFAULT_LADDER_FILTER_STATE);
  }

  private updateFilterState(patch: Partial<LadderFilterState>): void {
    const nextState = {
      ...this.filterState(),
      search: this.searchText().trim(),
      ...patch
    };

    this.applyFilterState(nextState);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toLadderQueryParams(nextState)
    });
  }

  private applyFilterState(state: LadderFilterState): void {
    if (state.search !== this.searchText().trim()) {
      this.searchText.set(state.search);
    }
    this.filterState.set(state);
    this.ladderPageStore.setFilterState(state);
  }
}
