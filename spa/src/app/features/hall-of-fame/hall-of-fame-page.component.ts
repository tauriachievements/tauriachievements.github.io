import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DataFileService } from '../../core/data-file.service';
import { setPageHeader } from '../../core/page-header';
import { injectQueryParamMap, injectReplaceUrl } from '../../core/url-state';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { LoadStateComponent } from '../../shared/load-state.component';
import { SpotlightDirective } from '../../shared/motion/spotlight.directive';
import {
  HALL_OF_FAME_FILE,
  HallOfFameFile,
  arenaTitleCards,
  championGroups,
  pickSeason,
  seasonOptions,
  seasonParam,
  speedRecords
} from './hall-of-fame';

@Component({
  selector: 'app-hall-of-fame-page',
  templateUrl: './hall-of-fame-page.component.html',
  styleUrls: ['./hall-of-fame-page.component.scss'],
  imports: [DatePipe, DecimalPipe, FilterDropdownComponent, LoadStateComponent, NgTemplateOutlet, RouterLink, SpotlightDirective],
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HallOfFamePageComponent {
  private readonly dataFiles = inject(DataFileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly replaceUrl = injectReplaceUrl();

  private readonly requestedSeason = signal<string | null>(null);
  readonly file = signal<HallOfFameFile | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);

  readonly season = computed(() => {
    const file = this.file();
    return file && pickSeason(file, this.requestedSeason());
  });
  readonly seasonOptions = computed(() => {
    const file = this.file();
    return file ? seasonOptions(file) : [];
  });
  readonly seasonLabels = computed(() => this.seasonOptions().map(option => option.label));
  readonly groups = computed(() => {
    const season = this.season();
    return season ? championGroups(season) : [];
  });
  readonly records = computed(() => {
    const season = this.season();
    return season ? speedRecords(season) : undefined;
  });
  readonly arenaCards = computed(() => {
    const season = this.season();
    return season ? arenaTitleCards(season) : [];
  });
  readonly lastEdited = computed(() => {
    const generatedAt = this.season()?.generatedAt;
    return generatedAt ? new Date(generatedAt) : undefined;
  });

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    injectQueryParamMap()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.requestedSeason.set(params.get('season')));
    this.loadData();
  }

  pickSeason(value: FilterDropdownValue): void {
    this.requestedSeason.set(value === undefined ? null : String(value));
    const file = this.file();
    const season = this.season();
    this.replaceUrl({ season: file && season ? seasonParam(file, season) : null });
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.dataFiles.getJson<HallOfFameFile>(HALL_OF_FAME_FILE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: file => {
          this.file.set(file);
          this.isLoading.set(false);
        },
        error: error => {
          console.error('Failed to load the Hall of Fame:', error);
          this.loadError.set('The Hall of Fame could not be loaded.');
          this.isLoading.set(false);
        }
      });
  }
}
