import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { getClassColor } from '../../game/class-colors';
import { CLASS_NAMES, Role } from '../../game/wow';
import { injectQueryParamMap, injectReplaceUrl, parseInteger } from '../../core/url-state';
import { setPageHeader } from '../../core/page-header';
import { raidCharacterLink, raidLogLink } from '../../core/page-links';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { FilterDropdownOption, FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { LoadStateComponent } from '../../shared/load-state.component';
import { TapTooltipDirective } from '../../shared/tap-tooltip.directive';
import { GlideDirective } from '../../shared/motion/glide.directive';
import { RaidDifficultySwitchComponent } from './raid-difficulty-switch.component';
import { RaidLogsDataService } from './raid-logs-data.service';
import { RaidDifficulty, RaidLogsIndex } from './raid-logs.types';
import { formatPerSecond } from './raid-display';
import { TraitSample } from './raid-traits';
import {
  MIN_CELL_SAMPLES,
  TWIN_ITEM_LEVEL_GAP,
  TWIN_TRAIT_GAP,
  curveBars,
  exchangeRate,
  filterTraitSamples,
  formatGain,
  formatRate,
  formatRelative,
  gearTwins,
  rateBars,
  rateHeadline,
  relativeColor,
  shortBandLabel,
  specTraitRows,
  traitCurve,
  traitGrid,
  traitLeaders,
  traitOverview,
  twinSummary
} from './raid-trait-stats';

const ALL_DIFFICULTIES = 'all';

const TWINS_SHOWN = 6;

const LEADERS_SHOWN = 10;

const ROLES: ReadonlyArray<{ role: Role; label: string; metric: string }> = [
  { role: 'dps', label: 'DPS', metric: 'DPS' },
  { role: 'tank', label: 'Tanks', metric: 'DPS' },
  { role: 'healer', label: 'Healers', metric: 'HPS' }
];

function parseRole(value: string | null): Role {
  return value === 'tank' || value === 'healer' ? value : 'dps';
}

@Component({
  selector: 'app-raid-logs-traits-page',
  imports: [RouterLink, DecimalPipe, DateLabelPipe, FilterDropdownComponent, LoadStateComponent, RaidDifficultySwitchComponent, TapTooltipDirective, GlideDirective],
  templateUrl: './raid-logs-traits-page.component.html',
  styleUrls: [
    './raid-logs-traits-page.component.scss',
    './raid-logs-traits-page.component.phone.scss',
    './raid-logs-traits-page.motion.scss'
  ],
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidLogsTraitsPageComponent {
  private readonly data = inject(RaidLogsDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly replaceUrl = injectReplaceUrl();
  private readonly queryParamMap = injectQueryParamMap();

  readonly index = signal<RaidLogsIndex | undefined>(undefined);
  readonly samples = signal<readonly TraitSample[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly lastEdited = computed(() => this.index()?.generatedAt);

  private readonly requestedDifficulty = signal<string | undefined>(undefined);
  readonly role = signal<Role>('dps');
  private readonly requestedSpec = signal<number | undefined>(undefined);
  readonly showAllTwins = signal(false);

  readonly roles = ROLES;
  readonly roleEntry = computed(() => ROLES.find(entry => entry.role === this.role()) ?? ROLES[0]);
  readonly metric = computed(() => this.roleEntry().metric);

  readonly difficultyCounts = computed(() => {
    const counts = new Map<string, number>([[ALL_DIFFICULTIES, this.samples().length]]);
    for (const sample of this.samples()) {
      counts.set(sample.difficulty.slug, (counts.get(sample.difficulty.slug) ?? 0) + 1);
    }
    return counts;
  });
  readonly difficultyOptions = computed<RaidDifficulty[]>(() => {
    const difficulties = (this.index()?.difficulties ?? []).filter(difficulty => difficulty.kills > 0);
    return [{ id: 0, slug: ALL_DIFFICULTIES, name: 'All', shortName: 'All', kills: this.samples().length }, ...difficulties];
  });
  readonly difficulty = computed(() => {
    const slug = this.requestedDifficulty();
    return slug && (this.difficultyCounts().get(slug) ?? 0) > 0
      ? this.index()?.difficulties.find(difficulty => difficulty.slug === slug)
      : undefined;
  });
  readonly selectedDifficulty = computed(() => this.difficulty()?.slug ?? ALL_DIFFICULTIES);

  private readonly roleSamples = computed(() => filterTraitSamples(this.samples(), { role: this.role(), difficulty: this.difficulty()?.slug }));
  readonly specOptions = computed<FilterDropdownOption[]>(() => {
    const specs = [...new Set(this.roleSamples().map(sample => sample.spec))]
      .sort((a, b) => (CLASS_NAMES[a.classId] ?? '').localeCompare(CLASS_NAMES[b.classId] ?? '') || a.name.localeCompare(b.name));
    return [
      { value: undefined, label: 'All specs' },
      ...specs.map(spec => ({ value: spec.id, label: `${spec.name} ${CLASS_NAMES[spec.classId] ?? ''}`.trim(), icon: spec.icon }))
    ];
  });
  readonly specWidthLabels = computed(() => this.specOptions().map(option => option.label));
  readonly spec = computed(() => {
    const id = this.requestedSpec();
    const spec = id === undefined ? undefined : this.index()?.specs.get(id);
    return spec?.role === this.role() ? spec : undefined;
  });
  readonly selectedSpec = computed(() => this.spec()?.id);
  readonly hasFilters = computed(() => this.difficulty() !== undefined || this.role() !== 'dps' || this.spec() !== undefined);

  readonly filtered = computed(() => {
    const spec = this.spec();
    return spec ? this.roleSamples().filter(sample => sample.spec === spec) : this.roleSamples();
  });
  readonly since = computed(() => this.samples().reduce((first, sample) => Math.min(first, sample.killedAt), Infinity));
  readonly overview = computed(() => traitOverview(this.filtered()));
  readonly rate = computed(() => exchangeRate(this.filtered()));
  readonly headline = computed(() => rateHeadline(this.rate()));
  readonly bars = computed(() => rateBars(this.rate()));
  readonly tenTraits = computed(() => {
    const rate = this.rate();
    return rate?.itemLevelsPerTrait === undefined ? undefined : formatGain(rate.perTrait * 10);
  });
  readonly curve = computed(() => curveBars(traitCurve(this.filtered(), this.rate()?.perItemLevel ?? 0)));
  readonly grid = computed(() => traitGrid(this.filtered()));
  readonly gridRows = computed(() => {
    const grid = this.grid();
    return grid.traits.map((band, row) => ({ band, cells: grid.cells[row] })).reverse();
  });
  readonly twins = computed(() => gearTwins(this.filtered()));
  readonly twinTotals = computed(() => twinSummary(this.twins()));
  readonly shownTwins = computed(() => this.showAllTwins() ? this.twins() : this.twins().slice(0, TWINS_SHOWN));
  readonly leaders = computed(() => traitLeaders(this.filtered(), LEADERS_SHOWN));
  readonly specRows = computed(() => specTraitRows(this.filtered()));
  readonly title = computed(() => {
    const spec = this.spec();
    const who = spec ? `${spec.name} ${CLASS_NAMES[spec.classId] ?? ''}`.trim() : this.roleEntry().label;
    const where = this.difficulty()?.name ?? 'every difficulty';
    return `${who} on ${where}`;
  });

  readonly minCellSamples = MIN_CELL_SAMPLES;
  readonly twinItemLevelGap = TWIN_ITEM_LEVEL_GAP;
  readonly twinTraitGap = TWIN_TRAIT_GAP;
  readonly twinsShown = TWINS_SHOWN;
  readonly characterLink = raidCharacterLink;
  readonly logLink = raidLogLink;
  readonly formatGain = formatGain;
  readonly formatRate = formatRate;
  readonly formatRelative = formatRelative;
  readonly formatPerSecond = formatPerSecond;
  readonly relativeColor = relativeColor;
  readonly shortBandLabel = shortBandLabel;

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    this.loadData();

    this.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        this.requestedDifficulty.set(params.get('difficulty') ?? undefined);
        this.role.set(parseRole(params.get('role')));
        this.requestedSpec.set(parseInteger(params.get('spec')));
        this.showAllTwins.set(false);
      });
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    forkJoin([this.data.index(), this.data.traitSamples()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([index, samples]) => {
          this.index.set(index);
          this.samples.set(samples);
          this.isLoading.set(false);
        },
        error: error => {
          console.error('Failed to load the raid traits:', error);
          this.loadError.set('The raid traits could not be loaded.');
          this.isLoading.set(false);
        }
      });
  }

  setDifficulty(slug: string): void {
    const difficulty = slug === ALL_DIFFICULTIES ? undefined : slug;
    this.requestedDifficulty.set(difficulty);
    if (difficulty) {
      this.data.lastDifficulty.set(difficulty);
    }
    this.writeUrl();
  }

  setRole(role: Role): void {
    if (role === this.role()) {
      return;
    }
    this.role.set(role);
    this.requestedSpec.set(undefined);
    this.writeUrl();
  }

  setSpec(value: FilterDropdownValue): void {
    this.requestedSpec.set(typeof value === 'number' ? value : undefined);
    this.writeUrl();
  }

  resetFilters(): void {
    this.requestedDifficulty.set(undefined);
    this.role.set('dps');
    this.requestedSpec.set(undefined);
    this.writeUrl();
  }

  classColor(classId: number): string {
    return getClassColor(classId) ?? '#e0e0e0';
  }

  margin(error: number): string {
    return `±${formatRate(error).replace(/^[+−]/, '')}`;
  }

  className(classId: number): string {
    return CLASS_NAMES[classId] ?? '';
  }

  private writeUrl(): void {
    this.replaceUrl({
      difficulty: this.difficulty()?.slug ?? null,
      role: this.role() === 'dps' ? null : this.role(),
      spec: this.spec()?.id ?? null
    });
  }
}
