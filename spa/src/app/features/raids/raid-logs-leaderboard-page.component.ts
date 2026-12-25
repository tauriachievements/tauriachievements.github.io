import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, forkJoin, of } from 'rxjs';
import { getClassIconPath } from '../../game/classIconHelper';
import { getClassColor } from '../../game/class-colors';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { FilterDropdownOption, FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { GlideDirective } from '../../shared/motion/glide.directive';
import { RaidDifficultySwitchComponent } from './raid-difficulty-switch.component';
import {
  RAID_PAGE_SIZE,
  characterGuildLink,
  formatPerSecond,
  guildsWithKills,
  nameMatches,
  raidRaceIcon
} from './raid-display';
import { raidCharacterLink } from '../../core/page-links';
import {
  MAX_SCORE,
  RankedScore,
  countsForScore,
  fitClassAndSpec,
  killsBefore,
  rankScores,
  rankedClassOptions,
  rankedSpecs,
  roleMetric,
  scoreChanges,
  scoreCharacters
} from './raid-scores';
import { RaidBoss, RaidCharacter, RaidDifficulty, RaidKillDetails, RaidLogsIndex, RaidSpec } from './raid-logs.types';
import { bossesInKillOrder, characterKey, defaultDifficulty } from './raid-logs';
import { RaidLogsDataService } from './raid-logs-data.service';
import { CLASS_NAMES, REALM_FILTER_OPTIONS, ROLE_FILTER_LABELS, Role } from '../../game/wow';
import { injectReplaceUrl, parseInteger, parsePage } from '../../core/url-state';
import { LoadStateComponent } from '../../shared/load-state.component';
import { PagerComponent } from '../../shared/pager.component';
import { GuildBadgeComponent } from '../../shared/guild-badge.component';
import { guildBadge } from '../../shared/guild-badge';
import { ScanChange, rankChangeLabel, signedChange, valueChangeLabel } from '../../shared/scan-change';
import { pageCount, pageSlice } from '../../shared/pager';
import { SkeletonBlock } from '../../shared/skeleton';
import { setPageHeader } from '../../core/page-header';
import { scoreColor, scoreTiers } from '../../shared/score-quality';

const ROWS_SKELETON: readonly SkeletonBlock[] = ['rows:15'];
const PAGE_SKELETON: readonly SkeletonBlock[] = ['switch:3', 'toolbar:4', ...ROWS_SKELETON];

interface Loaded {
  difficulty: RaidDifficulty;
  bossKills: RaidKillDetails[][];
}

interface BossTop {
  boss: RaidBoss;
  scored: boolean;
  best?: { value: number; character: RaidCharacter };
}

const ROLE_TABS: ReadonlyArray<{ id: Role; label: string; peers: string }> = [
  { id: 'dps', label: ROLE_FILTER_LABELS.dps, peers: 'damage dealer' },
  { id: 'tank', label: ROLE_FILTER_LABELS.tank, peers: 'tank' },
  { id: 'healer', label: ROLE_FILTER_LABELS.healer, peers: 'healer' }
];

function parseRole(role: string | null, legacyMetric: string | null): Role {
  return ROLE_TABS.find(tab => tab.id === role)?.id ?? (legacyMetric === 'hps' ? 'healer' : 'dps');
}

@Component({
  selector: 'app-raid-logs-leaderboard-page',
  imports: [
    RouterLink,
    FilterDropdownComponent,
    RaidDifficultySwitchComponent,
    GlideDirective,
    DateLabelPipe,
    DecimalPipe,
    LoadStateComponent,
    PagerComponent,
    GuildBadgeComponent
  ],
  templateUrl: './raid-logs-leaderboard-page.component.html',
  styleUrl: './raid-logs-leaderboard-page.component.scss',
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidLogsLeaderboardPageComponent {
  readonly characterKey = characterKey;

  private readonly data = inject(RaidLogsDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly replaceUrl = injectReplaceUrl();

  private readonly query = this.route.snapshot.queryParamMap;

  readonly roleTabs = ROLE_TABS;
  readonly maxScore = MAX_SCORE;
  readonly index = signal<RaidLogsIndex | undefined>(undefined);
  readonly loaded = signal<Loaded | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly lastEdited = computed(() => this.index()?.generatedAt);
  readonly skeleton = computed(() => (this.index() ? ROWS_SKELETON : PAGE_SKELETON));

  private readonly requestedDifficulty = signal(this.query.get('difficulty') ?? this.data.lastDifficulty());
  readonly role = signal<Role>(parseRole(this.query.get('role'), this.query.get('metric')));
  readonly metric = computed(() => roleMetric(this.role()));
  readonly roleTab = computed(() => ROLE_TABS.find(tab => tab.id === this.role()) ?? ROLE_TABS[0]);
  readonly classFilter = signal<number | undefined>(parseInteger(this.query.get('class')));
  readonly specFilter = signal<number | undefined>(parseInteger(this.query.get('spec')));
  readonly realmFilter = signal<string | undefined>(this.query.get('realm') ?? undefined);
  readonly search = signal(this.query.get('q') ?? '');
  readonly page = signal(parsePage(this.query.get('page')));
  readonly showHelp = signal(false);
  readonly hasFilters = computed(() =>
    this.classFilter() !== undefined || this.specFilter() !== undefined || this.realmFilter() !== undefined);
  private readonly genders = toSignal(this.data.genders(), { initialValue: new Map<string, number>() as ReadonlyMap<string, number> });

  readonly difficulty = computed(() => {
    const difficulties = this.index()?.difficulties ?? [];
    return difficulties.find(difficulty => difficulty.slug === this.requestedDifficulty() && difficulty.kills > 0)
      ?? defaultDifficulty(difficulties);
  });

  private readonly allScores = computed(() => {
    const loaded = this.loaded();
    const index = this.index();
    return loaded && index ? scoreCharacters(index.bosses, loaded.bossKills, this.role()) : [];
  });

  readonly scores = computed(() => {
    const loaded = this.loaded();
    const index = this.index();
    const spec = this.specFilter();
    if (spec === undefined) {
      return this.allScores();
    }
    return loaded && index ? scoreCharacters(index.bosses, loaded.bossKills, this.role(), spec) : [];
  });

  private readonly ranked = computed<RankedScore[]>(() => rankScores(this.scores(), {
    classId: this.classFilter(),
    realm: this.realmFilter()
  }));

  private readonly previousBossKills = computed(() => {
    const loaded = this.loaded();
    const newLogs = this.index()?.newLogs;
    if (!loaded || !newLogs?.size) {
      return undefined;
    }
    const previous = killsBefore(loaded.bossKills, newLogs);
    return previous.some((kills, boss) => kills.length < loaded.bossKills[boss].length) ? previous : undefined;
  });

  private readonly changes = computed(() => {
    const previousKills = this.previousBossKills();
    const index = this.index();
    if (!previousKills || !index) {
      return new Map<string, ScanChange>();
    }
    const previous = scoreCharacters(index.bosses, previousKills, this.role(), this.specFilter());
    return scoreChanges(this.ranked(), rankScores(previous, { classId: this.classFilter(), realm: this.realmFilter() }));
  });

  readonly changesSince = computed(() => this.previousBossKills() ? this.index()?.previousGeneratedAt : undefined);
  readonly hasChanges = computed(() => this.changes().size > 0);

  readonly rankings = computed<RankedScore[]>(() => {
    const query = this.search();
    return query ? this.ranked().filter(entry => nameMatches(entry.character.name, query)) : this.ranked();
  });

  private readonly scoreTiers = computed(() => scoreTiers(this.allScores().map(entry => entry.score)));

  readonly bossTops = computed<BossTop[]>(() => {
    const scores = this.allScores();
    return bossesInKillOrder(this.index()?.bosses ?? []).map(boss => {
      let best: BossTop['best'];
      for (const entry of scores) {
        const value = entry.bosses[boss.index].value;
        if (value > (best?.value ?? 0)) {
          best = { value, character: entry.character };
        }
      }
      return { boss, scored: countsForScore(boss), best };
    });
  });

  readonly total = computed(() => this.rankings().length);
  readonly pages = computed(() => pageCount(this.total(), RAID_PAGE_SIZE));
  readonly currentPage = computed(() => Math.min(this.page(), this.pages()));
  readonly shownRankings = computed(() => pageSlice(this.rankings(), this.currentPage(), RAID_PAGE_SIZE));

  private readonly specs = computed<ReadonlyMap<number, RaidSpec>>(() => this.index()?.specs ?? new Map());
  private readonly guildsWithKills = computed(() => guildsWithKills(this.index()?.kills ?? []));

  readonly classOptions = computed(() => rankedClassOptions(this.specs(), this.metric(), this.role()));

  readonly specOptions = computed<FilterDropdownOption[]>(() => {
    const index = this.index();
    const specs = index ? rankedSpecs(index.specs, this.classFilter(), this.metric(), this.role()) : [];
    return [{ value: undefined, label: 'All specs' }, ...specs.map(spec => ({ value: spec.id, label: spec.name, icon: spec.icon }))];
  });

  readonly realmOptions = REALM_FILTER_OPTIONS;

  readonly classWidthLabels: ReadonlyArray<string> = ['All classes', ...Object.values(CLASS_NAMES)];
  readonly specWidthLabels = computed<string[]>(() =>
    ['All specs', ...new Set([...(this.index()?.specs.values() ?? [])].map(spec => spec.name))]);
  readonly realmWidthLabels: ReadonlyArray<string> = this.realmOptions.map(option => option.label);

  readonly characterLink = raidCharacterLink;
  readonly classIcon = getClassIconPath;
  readonly formatPerSecond = formatPerSecond;
  readonly signed = signedChange;
  readonly rankChangeLabel = rankChangeLabel;

  private subscription?: Subscription;

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    this.data.lastDifficulty.set(this.requestedDifficulty());
    this.loadData();
  }

  loadData(): void {
    this.subscription?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.subscription = this.data.index()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: index => {
          this.index.set(index);
          this.fitFiltersToTab();
          this.loadDifficulty(index);
        },
        error: error => this.fail(error)
      });
  }

  setDifficulty(slug: string): void {
    this.requestedDifficulty.set(slug);
    this.data.lastDifficulty.set(slug);
    this.page.set(1);
    this.writeUrl();
    const index = this.index();
    if (index) {
      this.loadDifficulty(index);
    }
  }

  setRole(role: Role): void {
    if (role === this.role()) {
      return;
    }
    this.role.set(role);
    this.fitFiltersToTab();
    this.page.set(1);
    this.writeUrl();
  }

  private fitFiltersToTab(): void {
    const fitted = fitClassAndSpec(this.specs(), { classId: this.classFilter(), specId: this.specFilter() }, this.metric(), this.role());
    this.classFilter.set(fitted.classId);
    this.specFilter.set(fitted.specId);
  }

  setClassFilter(value: FilterDropdownValue): void {
    this.classFilter.set(typeof value === 'number' ? value : undefined);
    this.specFilter.set(undefined);
    this.fitFiltersToTab();
    this.page.set(1);
    this.writeUrl();
  }

  setSpecFilter(value: FilterDropdownValue): void {
    this.specFilter.set(typeof value === 'number' ? value : undefined);
    this.page.set(1);
    this.writeUrl();
  }

  resetFilters(): void {
    this.classFilter.set(undefined);
    this.specFilter.set(undefined);
    this.realmFilter.set(undefined);
    this.page.set(1);
    this.writeUrl();
  }

  setRealmFilter(value: FilterDropdownValue): void {
    this.realmFilter.set(typeof value === 'string' ? value : undefined);
    this.page.set(1);
    this.writeUrl();
  }

  setSearch(value: string): void {
    this.search.set(value);
    this.page.set(1);
    this.writeUrl();
  }

  goToPage(page: number): void {
    this.page.set(page);
    this.writeUrl();
  }

  classColor(classId: number): string {
    return getClassColor(classId) ?? '#e0e0e0';
  }

  readonly guildBadge = guildBadge;

  guildLink(character: RaidCharacter): string[] | undefined {
    return characterGuildLink(character, this.guildsWithKills());
  }

  raceIcon(character: RaidCharacter): string {
    return raidRaceIcon(character, this.genders());
  }

  scoreColor(entry: RankedScore): string {
    return scoreColor(entry.score, this.scoreTiers());
  }

  change(entry: RankedScore): ScanChange | undefined {
    return this.changes().get(characterKey(entry.character));
  }

  scoreChangeLabel(change: number): string {
    return valueChangeLabel(change, 'score');
  }

  private loadDifficulty(index: RaidLogsIndex): void {
    const difficulty = this.difficulty();
    if (!difficulty) {
      this.loadError.set('No kills are logged yet.');
      this.isLoading.set(false);
      return;
    }

    this.subscription?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(undefined);
    const files = index.bosses.map(boss => this.data.bossKills(index, boss, difficulty));
    this.subscription = (files.length ? forkJoin(files) : of([]))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: bossKills => {
          this.loaded.set({ difficulty, bossKills });
          this.isLoading.set(false);
        },
        error: error => this.fail(error)
      });
  }

  private fail(error: unknown): void {
    console.error('Failed to load the raid leaderboard:', error);
    this.loadError.set('The raid logs could not be loaded.');
    this.isLoading.set(false);
  }

  private writeUrl(): void {
    this.replaceUrl({
      difficulty: this.difficulty()?.slug ?? null,
      role: this.role() === 'dps' ? null : this.role(),
      class: this.classFilter() ?? null,
      spec: this.specFilter() ?? null,
      realm: this.realmFilter() ?? null,
      q: this.search() || null,
      page: this.currentPage() > 1 ? this.currentPage() : null
    });
  }
}
