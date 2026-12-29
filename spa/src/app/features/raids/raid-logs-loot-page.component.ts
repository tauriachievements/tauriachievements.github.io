import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { injectQueryParamMap, injectReplaceUrl } from '../../core/url-state';
import { setPageHeader } from '../../core/page-header';
import { raidLogLink } from '../../core/page-links';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { IconTipsComponent } from '../../shared/icon-tips.component';
import { FilterDropdownOption, FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { LoadStateComponent } from '../../shared/load-state.component';
import { prefersReducedMotion } from '../../shared/motion/motion';
import { RaidDifficultySwitchComponent } from './raid-difficulty-switch.component';
import { RaidLogsDataService } from './raid-logs-data.service';
import { RaidBoss, RaidDifficulty, RaidItemTooltips, RaidLogsIndex } from './raid-logs.types';
import { bossesInKillOrder } from './raid-logs';
import { ITEM_QUALITY_COLORS, iconSrcset, itemIconUrl, itemUrl } from './raid-display';
import { formatShare, heatColor } from './raid-analytics';
import { LootData } from './raid-loot';
import { LOOT_KINDS, LootKind, itemRank, parseLootKind } from './raid-loot-items';
import {
  LootRow,
  bossLoot,
  chanceGrid,
  filterLoot,
  formatOdds,
  isGear,
  kindRows,
  lootHighlights,
  lootRows,
  lootTotals
} from './raid-loot-stats';

const ALL_DIFFICULTIES = 'all';

const GEAR_SHOWN = 25;

const OTHER_SHOWN = 10;

const NO_LOOT: LootData = { encounters: [], drops: [] };

@Component({
  selector: 'app-raid-logs-loot-page',
  imports: [RouterLink, DecimalPipe, NgTemplateOutlet, DateLabelPipe, FilterDropdownComponent, IconTipsComponent, LoadStateComponent, RaidDifficultySwitchComponent],
  templateUrl: './raid-logs-loot-page.component.html',
  styleUrls: ['./raid-logs-loot-page.component.scss', './raid-logs-loot-page.component.phone.scss'],
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidLogsLootPageComponent {
  private readonly data = inject(RaidLogsDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly replaceUrl = injectReplaceUrl();
  private readonly queryParamMap = injectQueryParamMap();
  private readonly bossPicker = viewChild<ElementRef<HTMLElement>>('bossPicker');

  readonly index = signal<RaidLogsIndex | undefined>(undefined);
  readonly loot = signal<LootData>(NO_LOOT);
  readonly itemTooltips = signal<RaidItemTooltips>(new Map());
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly lastEdited = computed(() => this.index()?.generatedAt);

  private readonly requestedDifficulty = signal<string | undefined>(undefined);
  private readonly requestedBoss = signal<string | undefined>(undefined);
  readonly kind = signal<LootKind | undefined>(undefined);
  readonly showAllGear = signal(false);
  readonly showAllOther = signal(false);

  readonly bosses = computed(() => bossesInKillOrder(this.index()?.bosses ?? []));
  readonly bossesWithLoot = computed(() => new Set(this.loot().encounters.map(encounter => encounter.boss)));
  readonly boss = computed(() => [...this.bossesWithLoot()].find(boss => boss.slug === this.requestedBoss()));

  private readonly bossData = computed(() => filterLoot(this.loot(), { boss: this.boss() }));
  readonly difficultyCounts = computed(() => {
    const counts = new Map<string, number>([[ALL_DIFFICULTIES, lootTotals(this.bossData()).kills]]);
    for (const { difficulty, kills } of this.bossData().encounters) {
      counts.set(difficulty.slug, (counts.get(difficulty.slug) ?? 0) + kills);
    }
    return counts;
  });
  readonly difficultyOptions = computed<RaidDifficulty[]>(() => [
    { id: 0, slug: ALL_DIFFICULTIES, name: 'All', shortName: 'All', kills: lootTotals(this.loot()).kills },
    ...(this.index()?.difficulties ?? [])
  ]);
  readonly difficulty = computed(() => {
    const slug = this.requestedDifficulty();
    return slug && this.difficultyCounts().has(slug)
      ? this.index()?.difficulties.find(difficulty => difficulty.slug === slug)
      : undefined;
  });
  readonly selectedDifficulty = computed(() => this.difficulty()?.slug ?? ALL_DIFFICULTIES);
  readonly hasFilters = computed(() => this.difficulty() !== undefined || this.boss() !== undefined || this.kind() !== undefined);

  readonly filtered = computed(() => filterLoot(this.bossData(), { difficulty: this.difficulty() }));
  readonly totals = computed(() => lootTotals(this.filtered()));
  readonly highlights = computed(() => lootHighlights(this.filtered()));
  readonly bossRows = computed(() => (this.boss() ? [] : bossLoot(this.filtered())));
  readonly grid = computed(() => chanceGrid(this.bossData()));

  private readonly rows = computed(() => lootRows(this.filtered().drops));
  readonly kindRows = computed(() => kindRows(this.rows()));
  readonly gear = computed(() => {
    const kind = this.kind();
    return this.rows().filter(row => isGear(row) && (kind === undefined || row.type?.kind === kind));
  });
  readonly shownGear = computed(() => (this.showAllGear() ? this.gear() : this.gear().slice(0, GEAR_SHOWN)));
  readonly other = computed(() => this.rows().filter(row => !isGear(row)));
  readonly shownOther = computed(() => (this.showAllOther() ? this.other() : this.other().slice(0, OTHER_SHOWN)));
  readonly largestChance = computed(() => this.gear().reduce((most, row) => Math.max(most, row.chance), 0));

  readonly title = computed(() =>
    `Loot from ${this.boss()?.name ?? 'every boss'} on ${this.difficulty()?.name ?? 'every difficulty'}`);
  readonly kindName = computed(() => LOOT_KINDS.find(entry => entry.kind === this.kind())?.label.toLowerCase() ?? 'gear');

  readonly kindOptions: FilterDropdownOption[] = [
    { value: undefined, label: 'All types' },
    ...LOOT_KINDS.map(({ kind, label }) => ({ value: kind, label }))
  ];
  readonly kindWidthLabels = this.kindOptions.map(option => option.label);
  readonly gearShown = GEAR_SHOWN;
  readonly otherShown = OTHER_SHOWN;
  readonly logLink = raidLogLink;
  readonly itemUrl = itemUrl;
  readonly itemRank = itemRank;
  readonly icon = itemIconUrl;
  readonly iconSrcset = iconSrcset;
  readonly formatOdds = formatOdds;
  readonly formatShare = formatShare;
  readonly heatColor = heatColor;

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    this.loadData();

    this.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        this.requestedDifficulty.set(params.get('difficulty') ?? undefined);
        this.requestedBoss.set(params.get('boss') ?? undefined);
        this.kind.set(parseLootKind(params.get('type')));
        this.showFirst();
      });
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    forkJoin([this.data.index(), this.data.loot()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([index, loot]) => {
          this.index.set(index);
          this.loot.set(loot);
          this.isLoading.set(false);
          this.loadItemTooltips();
        },
        error: error => {
          console.error('Failed to load the raid loot:', error);
          this.loadError.set('The raid loot could not be loaded.');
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

  setBoss(boss: RaidBoss | undefined): void {
    this.requestedBoss.set(boss?.slug);
    this.showFirst();
    this.writeUrl();
  }

  openBoss(boss: RaidBoss): void {
    this.setBoss(boss);
    this.bossPicker()?.nativeElement.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }

  setKind(value: FilterDropdownValue): void {
    this.kind.set(parseLootKind(typeof value === 'string' ? value : null));
    this.showFirst();
    this.writeUrl();
  }

  resetFilters(): void {
    this.requestedDifficulty.set(undefined);
    this.requestedBoss.set(undefined);
    this.kind.set(undefined);
    this.showFirst();
    this.writeUrl();
  }

  qualityColor(quality: number): string {
    return ITEM_QUALITY_COLORS[quality] ?? ITEM_QUALITY_COLORS[1];
  }

  itemNote(row: LootRow): string {
    return [row.type?.label, this.boss() ? undefined : row.bosses[0].shortName].filter(part => part !== undefined).join(' · ');
  }

  private loadItemTooltips(): void {
    this.data.itemTooltips()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(tooltips => this.itemTooltips.set(tooltips));
  }

  private showFirst(): void {
    this.showAllGear.set(false);
    this.showAllOther.set(false);
  }

  private writeUrl(): void {
    this.replaceUrl({
      difficulty: this.difficulty()?.slug ?? null,
      boss: this.boss()?.slug ?? null,
      type: this.kind() ?? null
    });
  }
}
