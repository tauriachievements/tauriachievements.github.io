import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { MythicPlusDungeon, MythicPlusIndex, MythicPlusRun, exportedAt, formatKeyLevel, seasonScoreColors } from './mythic-plus';
import { KeyList } from './mythic-plus-key-lists';
import { keyTimesByLevel } from './mythic-plus-key-times';
import { MythicPlusDataService, mythicPlusLoadError } from './mythic-plus-data.service';
import { MythicPlusAffixIconsComponent } from './mythic-plus-affix-icons.component';
import { MythicPlusMemberLinksComponent } from './mythic-plus-member-links.component';
import { MythicPlusRoleIconComponent } from './mythic-plus-role-icon.component';
import { injectRunAge } from './mythic-plus-run-age';
import { MythicPlusTimerBarComponent } from './mythic-plus-timer-bar.component';
import { RunView, toRunView } from './mythic-plus-views';
import { seasonName } from './mythic-plus-seasons';
import { injectCompactViewport } from '../../shared/compact-viewport';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { FilterDropdownOption, FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { LoadStateComponent } from '../../shared/load-state.component';
import { injectQueryParamMap, injectReplaceUrl, parseInteger } from '../../core/url-state';
import { setPageHeader } from '../../core/page-header';

const KEY_TIMES_CARDS_QUERY = '(max-width: 1199px)';

interface ClearRow {
  dungeon: MythicPlusDungeon;
  run?: RunView;
}

interface LevelSection {
  level: number;
  title: string;
  clears: ClearRow[];
}

@Component({
  selector: 'app-mythic-plus-key-times-page',
  imports: [
    DateLabelPipe,
    DecimalPipe,
    FilterDropdownComponent,
    LoadStateComponent,
    MythicPlusAffixIconsComponent,
    MythicPlusMemberLinksComponent,
    MythicPlusRoleIconComponent,
    MythicPlusTimerBarComponent,
    NgTemplateOutlet
  ],
  templateUrl: './mythic-plus-key-times-page.component.html',
  styleUrl: './mythic-plus-key-times-page.component.scss',
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusKeyTimesPageComponent implements OnInit {
  private readonly mythicPlusData = inject(MythicPlusDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly replaceUrl = injectReplaceUrl();

  readonly list = inject(ActivatedRoute).snapshot.data['list'] as KeyList;
  readonly cards = injectCompactViewport(KEY_TIMES_CARDS_QUERY);
  readonly completedAgo = injectRunAge();

  readonly index = signal<MythicPlusIndex | undefined>(undefined);
  readonly seasonLabel = computed(() => seasonName(this.index()?.season));
  readonly runs = signal<readonly MythicPlusRun[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  private readonly pickedLevel = signal<number | undefined>(undefined);

  private readonly levels = computed<LevelSection[]>(() => {
    const index = this.index();
    const affixes = new Map((index?.affixes ?? []).map(affix => [affix.id, affix]));
    const colors = seasonScoreColors(index);
    return keyTimesByLevel(this.runs(), index?.dungeons ?? [], this.list.order).map(({ level, clears }) => ({
      level,
      title: formatKeyLevel(level),
      clears: clears.map(({ dungeon, run }) => ({ dungeon, run: run && toRunView(run, dungeon, affixes, colors) }))
    }));
  });

  readonly level = computed(() => this.levels().find(section => section.level === this.pickedLevel())?.level);
  readonly shownLevels = computed(() => {
    const level = this.level();
    return level === undefined ? this.levels() : this.levels().filter(section => section.level === level);
  });
  readonly levelOptions = computed<FilterDropdownOption[]>(() => [
    { value: undefined, label: 'All key levels' },
    ...this.levels().map(({ level, title }) => ({ value: level, label: title }))
  ]);
  readonly levelLabels = computed(() => this.levelOptions().map(option => option.label));

  constructor() {
    setPageHeader(() => ({ lastEdited: exportedAt(this.index()) }));
    injectQueryParamMap()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.pickedLevel.set(parseInteger(params.get('level'))));
  }

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.mythicPlusData.season()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ index, runs }) => {
          this.index.set(index);
          this.runs.set(runs);
          this.isLoading.set(false);
        },
        error: error => {
          console.error(`Failed to load the ${this.list.order} Mythic+ keys:`, error);
          this.loadError.set(mythicPlusLoadError(error));
          this.isLoading.set(false);
        }
      });
  }

  setLevel(value: FilterDropdownValue): void {
    this.pickedLevel.set(typeof value === 'number' ? value : undefined);
    this.replaceUrl({ level: this.level() ?? null });
  }
}
