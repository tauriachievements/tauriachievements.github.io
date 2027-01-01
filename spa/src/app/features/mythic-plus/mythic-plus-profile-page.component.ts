import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { getClassCrestPath } from '../../game/classIconHelper';
import { injectCompactViewport } from '../../shared/compact-viewport';
import {
  MythicPlusAffix,
  MythicPlusIndex,
  MythicPlusRun,
  PlayerScore,
  WEEK_AFFIX_IDS,
  WEEK_LABELS,
  WEEK_TYPES,
  characterKey,
  exportedAt,
  keyPoints,
  keystoneUpgrades,
  latestFirst,
  rankPlayers,
  rankRuns,
  runIncludesCharacter,
  ScopeRank,
  scopeRank,
  runScoreColor,
  seasonScoreColors,
  splitScore,
  upgradeStars,
  ROLE_LABELS
} from './mythic-plus';
import { scoreColor } from '../../shared/score-quality';
import {
  CharacterLink,
  affixPairs,
  affixesParam,
  characterParam,
  dungeonRankLabel,
  dungeonRanks,
  findCharacters,
  formatTopPercent,
  frequentTeammates,
  pageOfRank,
  pairedAffixes,
  parsePickedAffixes,
  profileScanChange,
  rankChangeLabel,
  runSummary,
  runTimeSpan,
  runsWithAffixes,
  scoreChangeLabel,
  scoreChart,
  scoreOverTime,
  searchCharacters,
  sortRuns,
  specsPlayed,
  toCharacterLink
} from './mythic-plus-profile';
import { MythicPlusCharacterSearchComponent } from './mythic-plus-character-search.component';
import { DUNGEON_BESTS_CARDS_QUERY, DungeonBest, MythicPlusDungeonBestsComponent, WeekColumn } from './mythic-plus-dungeon-bests.component';
import { guildLadderLink, guildOf, inGuild } from './mythic-plus-guild';
import { MythicPlusRunsListComponent } from './mythic-plus-runs-list.component';
import {
  MYTHIC_PLUS_CARDS_PAGE_SIZE,
  MYTHIC_PLUS_CARDS_QUERY,
  MYTHIC_PLUS_PAGE_SIZE,
  MemberView,
  RunRow,
  RunSort,
  RunSortKey,
  nextRunSort,
  runSortLabel,
  toMemberView,
  toRunView
} from './mythic-plus-views';
import { seasonName } from './mythic-plus-seasons';
import { CountUpDirective } from '../../shared/motion/count-up.directive';
import { characterTransitionName } from '../../shared/motion/motion';
import { RevealDirective } from '../../shared/motion/reveal.directive';
import { MythicPlusDataService, mythicPlusLoadError } from './mythic-plus-data.service';
import { SpotlightDirective } from '../../shared/motion/spotlight.directive';
import { CLASS_NAMES, Role, realmSlug } from '../../game/wow';
import { specIconFor, specRoleFor } from '../../game/wow-specs';
import { injectReplaceUrl, parsePage } from '../../core/url-state';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { FilterDropdownOption, FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { LoadStateComponent } from '../../shared/load-state.component';
import { NO_VALUE } from '../../shared/missing-value';
import { PagerComponent } from '../../shared/pager.component';
import { pageCount, pageSlice } from '../../shared/pager';
import { setPageHeader } from '../../core/page-header';
import { characterSegment, mythicPlusProfileLink } from '../../core/page-links';

function affixOptions(affixes: readonly MythicPlusAffix[]): FilterDropdownOption[] {
  return [
    { value: undefined, label: 'All affixes' },
    ...affixes.map(affix => ({ value: affix.id, label: affix.name, icon: affix.icon }))
  ];
}

const RUN_SORT_KEYS: readonly RunSortKey[] = ['rank', 'level', 'time', 'score', 'completed'];

const CARD_SORTS: readonly RunSort[] = (['completed', 'score', 'level', 'time'] as const)
  .flatMap(key => [{ key, reversed: false }, { key, reversed: true }]);

const TEAMMATE_COUNT = 8;
const SEARCH_RESULT_COUNT = 20;
const RUNS_PAGE_SIZE = 25;

interface RankTile {
  scope: string;
  label: string;
  link: string[];
  icon?: string;
  role?: Role;
  rank: number;
  total: number;
  top: string;
  queryParams: Params;
  rankChange?: number;
  newSinceLastScan?: boolean;
}

interface TeammateView {
  key: string;
  member: MemberView;
  runs: number;
  dungeon: string;
  dungeonName: string;
  keyLevel: number;
  upgrades: number;
}

@Component({
  selector: 'app-mythic-plus-profile-page',
  imports: [
    RouterLink,
    MythicPlusRunsListComponent,
    MythicPlusCharacterSearchComponent,
    MythicPlusDungeonBestsComponent,
    CountUpDirective,
    RevealDirective,
    SpotlightDirective,
    DecimalPipe,
    NgTemplateOutlet,
    FilterDropdownComponent,
    LoadStateComponent,
    PagerComponent
  ],
  providers: [FilterDropdownCoordinatorService],
  templateUrl: './mythic-plus-profile-page.component.html',
  styleUrls: ['./mythic-plus-profile-page.component.scss', './mythic-plus-profile-page.component.phone.scss', './mythic-plus-profile-page.motion.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusProfilePageComponent implements OnInit {
  private readonly mythicPlusData = inject(MythicPlusDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly replaceUrl = injectReplaceUrl();

  readonly cards = injectCompactViewport(MYTHIC_PLUS_CARDS_QUERY);
  readonly bestCards = injectCompactViewport(DUNGEON_BESTS_CARDS_QUERY);
  private readonly phone = injectCompactViewport();
  private readonly pageSize = computed(() => this.cards() ? MYTHIC_PLUS_CARDS_PAGE_SIZE : MYTHIC_PLUS_PAGE_SIZE);

  readonly index = signal<MythicPlusIndex | undefined>(undefined);
  readonly seasonLabel = computed(() => seasonName(this.index()?.season));
  readonly lastEdited = computed(() => exportedAt(this.index()));
  readonly allRuns = signal<readonly MythicPlusRun[]>([]);
  private readonly allInvalidRuns = signal<readonly MythicPlusRun[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly urlRealm = computed(() => this.params().get('realm') ?? '');
  readonly urlName = computed(() => this.params().get('name') ?? '');
  private readonly queryParams = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });

  readonly dungeons = computed(() => this.index()?.dungeons ?? []);
  private readonly dungeonsById = computed(() => new Map(this.dungeons().map(dungeon => [dungeon.id, dungeon])));
  private readonly affixesById = computed(() => new Map((this.index()?.affixes ?? []).map(affix => [affix.id, affix])));
  private readonly scoreColors = computed(() => seasonScoreColors(this.index()));

  readonly ranking = computed(() => rankPlayers(this.allRuns()));
  private readonly characters = computed(() =>
    this.ranking().map(player => ({ name: player.member.name, realm: player.member.realm, player })));
  private readonly runRanks = computed(() => new Map(rankRuns(this.allRuns()).map((run, position) => [run.id, position + 1])));

  readonly matches = computed(() =>
    findCharacters(this.characters(), this.urlRealm(), this.urlName()).map(match => match.player));

  readonly player = computed<PlayerScore | undefined>(() => {
    const matches = this.matches();
    return matches.length === 1 ? matches[0] : undefined;
  });
  readonly key = computed(() => this.player()?.key);
  readonly member = computed(() => {
    const player = this.player();
    return player && toMemberView(player.member);
  });
  readonly classCrest = computed(() => {
    const player = this.player();
    return player && getClassCrestPath(player.member.class);
  });
  readonly crestTransition = computed(() => {
    const key = this.player()?.key;
    return key ? characterTransitionName(key, 'crest') : null;
  });
  readonly nameTransition = computed(() => {
    const key = this.player()?.key;
    return key ? characterTransitionName(key, 'name') : null;
  });
  readonly showRunsParams = computed<Params>(() => {
    const member = this.player()?.member;
    return member ? { character: characterParam(member) } : {};
  });
  readonly realmName = computed(() => {
    const slug = realmSlug(this.urlRealm());
    return this.characters().find(character => realmSlug(character.realm) === slug)?.realm ?? this.urlRealm();
  });

  readonly ambiguous = computed<CharacterLink[]>(() =>
    this.matches().length > 1 ? this.matches().map(toCharacterLink) : []);

  readonly runs = computed(() => this.characterRuns(this.allRuns()));
  private readonly invalidRuns = computed(() => this.characterRuns(this.allInvalidRuns()));

  readonly scanChange = computed(() => profileScanChange(this.index(), this.key()));

  readonly specs = computed(() => {
    const player = this.player();
    return player
      ? specsPlayed(this.runs(), player.key)
        .map(played => ({ ...played, icon: specIconFor(played.class, played.spec) }))
      : [];
  });

  private readonly pickedSpec = linkedSignal<{ key?: string; spec?: string }, string | undefined>({
    source: () => ({ key: this.key(), spec: this.queryParams().get('spec') ?? undefined }),
    computation: ({ spec }) => spec
  });
  readonly selectedSpec = computed(() => {
    const spec = this.pickedSpec();
    const specs = this.specs();
    return specs.length > 1 && specs.some(played => played.spec === spec) ? spec : undefined;
  });

  private readonly pickedDungeon = linkedSignal<{ key?: string; dungeon?: string }, string | undefined>({
    source: () => ({ key: this.key(), dungeon: this.queryParams().get('dungeon') ?? undefined }),
    computation: ({ dungeon }) => dungeon
  });
  readonly selectedDungeon = computed(() => this.dungeonsById().get(this.pickedDungeon() ?? ''));
  readonly selectedDungeonId = computed(() => this.selectedDungeon()?.id);
  readonly dungeonOptions = computed<FilterDropdownOption[]>(() => [
    { value: undefined, label: 'All dungeons' },
    ...this.dungeons().map(dungeon => ({ value: dungeon.id, label: dungeon.name, icon: dungeon.icon }))
  ]);

  private readonly affixes = computed(() => this.index()?.affixes ?? []);
  private readonly affixPairs = computed(() => affixPairs(this.allRuns()));
  private readonly pickedAffixes = linkedSignal<{ key?: string; affixes: string | null }, string | null>({
    source: () => ({ key: this.key(), affixes: this.queryParams().get('affixes') }),
    computation: ({ affixes }) => affixes
  });
  private readonly selectedAffixes = computed(() => parsePickedAffixes(this.pickedAffixes(), this.affixes(), this.affixPairs()));
  readonly firstAffixId = computed(() => this.selectedAffixes()[0]?.id);
  readonly secondAffixId = computed(() => this.selectedAffixes()[1]?.id);
  readonly firstAffixOptions = computed(() => affixOptions(this.affixes()));
  readonly secondAffixOptions = computed(() =>
    affixOptions(pairedAffixes(this.affixes(), this.affixPairs(), this.selectedAffixes()[0])));

  readonly hasRunFilters = computed(() => !!this.selectedDungeon() || this.selectedAffixes().length > 0);

  readonly specRuns = computed(() => this.inSelectedSpec(this.runs()));
  private readonly filteredRuns = computed(() => this.inRunFilters(this.specRuns()));
  private readonly listedRuns = computed(() => {
    const invalid = this.inRunFilters(this.inSelectedSpec(this.invalidRuns()));
    return [...this.filteredRuns(), ...invalid];
  });
  readonly noRunsLabel = computed(() => {
    const dungeon = this.selectedDungeon();
    const affixes = this.selectedAffixes().map(affix => affix.name).join(' and ');
    const spec = this.selectedSpec();
    return `No ${dungeon ? `${dungeon.name} ` : ''}runs${affixes ? ` with ${affixes}` : ''}${spec ? ` as ${spec}` : ''} this season.`;
  });

  private readonly specRanking = computed(() => {
    const member = this.player()?.member;
    const spec = this.selectedSpec() ?? member?.spec;
    return member
      ? rankPlayers(this.allRuns(), entry => entry.class === member.class && entry.spec === spec)
      : [];
  });

  private readonly tileRole = computed(() => {
    const member = this.player()?.member;
    return member && (specRoleFor(member.class, this.selectedSpec() ?? member.spec) ?? member.role);
  });

  private readonly roleRanking = computed(() => {
    const role = this.tileRole();
    return role ? rankPlayers(this.allRuns(), entry => entry.role === role) : [];
  });

  readonly shownScore = computed<PlayerScore | undefined>(() => {
    const key = this.key();
    return this.selectedSpec() ? this.specRanking().find(entry => entry.key === key) : this.player();
  });

  readonly color = computed(() => scoreColor(this.shownScore()?.score ?? 0, this.scoreColors().tiers));

  readonly headerScanChange = computed(() => this.selectedSpec() ? undefined : this.scanChange());

  readonly notPlayedLabel = computed(() => {
    const spec = this.selectedSpec();
    return spec ? `Not played as ${spec}` : 'Not played';
  });

  readonly summary = computed(() => runSummary(this.specRuns(), this.dungeons()));

  readonly ranks = computed<RankTile[]>(() => {
    const player = this.player();
    if (!player) {
      return [];
    }

    const { key, member } = player;
    const realm = realmSlug(member.realm);
    const className = CLASS_NAMES[member.class] ?? 'Unknown';
    const spec = this.selectedSpec() ?? member.spec;
    const role = this.tileRole();
    const ranking = this.ranking();
    const tile = (scope: string, label: string, found: ScopeRank | undefined, filters: Params, icon?: string): RankTile[] => {
      if (!found) {
        return [];
      }

      const page = pageOfRank(found.position ?? found.rank, this.pageSize());
      return [{
        scope,
        label,
        link: ['/mythic-plus'],
        icon,
        ...found,
        top: formatTopPercent(found),
        queryParams: { view: 'players', ...filters, character: characterParam(member), page: page > 1 ? page : undefined },
        rankChange: scope === 'Overall' ? this.scanChange()?.rank : undefined,
        newSinceLastScan: scope === 'Overall' && this.scanChange()?.isNew
      }];
    };

    const guild = guildOf(member);
    const isMember = guild && inGuild(guild);
    const guildRank = isMember && scopeRank(ranking, key, entry => isMember(entry.member));
    const guildTile: RankTile[] = guild && guildRank
      ? [{
        scope: 'Guild',
        label: guild.name,
        link: guildLadderLink(guild),
        ...guildRank,
        top: formatTopPercent(guildRank),
        queryParams: { character: characterParam(member) }
      }]
      : [];

    return [
      ...tile('Overall', 'All realms', scopeRank(ranking, key), {}),
      ...tile('Realm', member.realm, scopeRank(ranking, key, entry => realmSlug(entry.member.realm) === realm), { realm }),
      ...guildTile,
      ...tile('Class', className, scopeRank(ranking, key, entry => entry.member.class === member.class),
        { class: member.class }, this.member()?.classIcon),
      ...tile('Spec', `${spec} ${className}`, scopeRank(this.specRanking(), key),
        { class: member.class, spec }, specIconFor(member.class, spec)),
      ...(role ? tile('Role', ROLE_LABELS[role], scopeRank(this.roleRanking(), key), { role }).map(found => ({ ...found, role })) : [])
    ];
  });

  readonly weekColumns = computed<WeekColumn[]>(() => {
    const affixes = this.affixesById();
    return WEEK_TYPES.map(week => ({ week, label: WEEK_LABELS[week], icon: affixes.get(WEEK_AFFIX_IDS[week])?.icon }));
  });

  readonly dungeonBests = computed<DungeonBest[]>(() => {
    const weekBests = this.shownScore()?.weekBests;
    const affixes = this.affixesById();
    const colors = this.scoreColors();
    const counted = [...(weekBests?.values() ?? [])].flatMap(bests => WEEK_TYPES.flatMap(week => bests[week] ?? []));
    const ranks = dungeonRanks(this.allRuns(), counted);
    return this.dungeons().map(dungeon => {
      const bests = weekBests?.get(dungeon.id) ?? {};
      const points = splitScore([bests]);
      return {
        dungeon,
        points,
        color: runScoreColor(points, colors),
        played: WEEK_TYPES.some(week => bests[week]),
        weeks: WEEK_TYPES.map(week => {
          const run = bests[week];
          const rank = run && ranks.get(run.id);
          return {
            week,
            label: WEEK_LABELS[week],
            run: run && toRunView(run, dungeon, affixes, colors),
            points: run ? keyPoints(run.score) : 0,
            rank,
            rankLabel: rank ? dungeonRankLabel(rank, dungeon.name) : ''
          };
        })
      };
    });
  });

  readonly upgradeStars = upgradeStars;
  readonly noValue = NO_VALUE;
  readonly rankChangeLabel = rankChangeLabel;
  readonly scoreChangeLabel = scoreChangeLabel;

  private readonly seasonSpan = computed(() => runTimeSpan(this.allRuns()));
  readonly timeline = computed(() => {
    const { first, last } = this.seasonSpan();
    return this.player() ? scoreOverTime(this.specRuns(), first, last) : [];
  });

  readonly chart = computed(() => scoreChart(this.timeline(), this.phone() ? 4 : 6));

  readonly expandedRunId = linkedSignal<string | undefined, string | undefined>({ source: this.key, computation: () => undefined });
  private readonly pickedRunsPage = linkedSignal<{ key?: string; page: string | null }, number>({
    source: () => ({ key: this.key(), page: this.queryParams().get('page') }),
    computation: ({ page }) => parsePage(page)
  });
  readonly runSort = linkedSignal<string | undefined, RunSort>({
    source: this.key,
    computation: () => ({ key: 'completed', reversed: false })
  });
  readonly runSortKeys = RUN_SORT_KEYS;
  readonly runSortOptions: FilterDropdownOption[] = CARD_SORTS.map(sort => ({ value: runSortLabel(sort), label: runSortLabel(sort) }));
  readonly selectedRunSort = computed(() => {
    const { key, reversed } = this.runSort();
    return runSortLabel({ key: key === 'rank' ? 'score' : key, reversed });
  });
  readonly runsCaption = computed(() => `Mythic+ runs, ${runSortLabel(this.runSort()).toLowerCase()}`);
  readonly historyRuns = computed(() => sortRuns(this.listedRuns(), this.runSort()));
  readonly runsPages = computed(() => pageCount(this.historyRuns().length, RUNS_PAGE_SIZE));
  readonly runsPage = computed(() => Math.min(this.pickedRunsPage(), this.runsPages()));
  readonly historyRows = computed<RunRow[]>(() => {
    const dungeons = this.dungeonsById();
    const affixes = this.affixesById();
    const colors = this.scoreColors();
    const ranks = this.runRanks();
    return pageSlice(this.historyRuns(), this.runsPage(), RUNS_PAGE_SIZE).flatMap(run => {
      const dungeon = dungeons.get(run.dungeon);
      return dungeon ? [{ ...toRunView(run, dungeon, affixes, colors), rank: ranks.get(run.id) ?? 0 }] : [];
    });
  });

  readonly teammates = computed<TeammateView[]>(() => {
    const key = this.key();
    const dungeons = this.dungeonsById();
    return key
      ? frequentTeammates(this.specRuns(), key, TEAMMATE_COUNT).map(mate => {
        const dungeon = dungeons.get(mate.bestRun.dungeon);
        return {
          key: mate.key,
          member: toMemberView(mate.member),
          runs: mate.runs,
          dungeon: dungeon?.shortName ?? mate.bestRun.dungeon,
          dungeonName: dungeon?.name ?? mate.bestRun.dungeon,
          keyLevel: mate.bestRun.keyLevel,
          upgrades: keystoneUpgrades(mate.bestRun.clearTimeSeconds, dungeon?.timerSeconds ?? 0)
        };
      })
      : [];
  });

  readonly searchQuery = linkedSignal(() => this.urlName());
  readonly searchResults = computed(() =>
    searchCharacters(this.ranking(), this.searchQuery(), { limit: SEARCH_RESULT_COUNT }));

  openProfile(member: MemberView): void {
    this.router.navigate(member.profileLink);
  }

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    effect(() => {
      const member = this.player()?.member;
      if (member && characterSegment(member) !== this.params().get('character')) {
        untracked(() => this.writeUrl());
      }
    });
  }

  private writeUrl(): void {
    const member = this.player()?.member;
    if (member) {
      const page = this.runsPage();
      this.replaceUrl({
        spec: this.selectedSpec() ?? null,
        dungeon: this.selectedDungeonId() ?? null,
        affixes: affixesParam(this.selectedAffixes()),
        page: page > 1 ? page : null
      }, { path: mythicPlusProfileLink(member) });
    }
  }

  ngOnInit(): void {
    this.loadData();
  }

  selectSpec(spec: string | undefined): void {
    const member = this.player()?.member;
    const next = spec === this.selectedSpec() ? undefined : spec;
    if (!member || next === this.selectedSpec()) {
      return;
    }

    this.pickedSpec.set(next);
    this.pickedRunsPage.set(1);
    this.expandedRunId.set(undefined);
    this.writeUrl();
  }

  setDungeon(value: FilterDropdownValue): void {
    this.pickedDungeon.set(typeof value === 'string' ? value : undefined);
    this.pickedRunsPage.set(1);
    this.expandedRunId.set(undefined);
    this.writeUrl();
  }

  setFirstAffix(value: FilterDropdownValue): void {
    const first = this.affixes().find(affix => affix.id === value);
    this.pickAffixes(first ? [first, ...this.selectedAffixes().slice(1)] : []);
  }

  setSecondAffix(value: FilterDropdownValue): void {
    this.pickAffixes([
      ...this.selectedAffixes().slice(0, 1),
      ...this.affixes().filter(affix => affix.id === value)
    ]);
  }

  toggleRun(runId: string): void {
    this.expandedRunId.update(current => current === runId ? undefined : runId);
  }

  sortRunsBy(key: RunSortKey): void {
    this.setRunSort(nextRunSort(this.runSort(), key));
  }

  pickRunSort(value: FilterDropdownValue): void {
    const sort = CARD_SORTS.find(option => runSortLabel(option) === value);
    if (sort) {
      this.setRunSort(sort);
    }
  }

  private setRunSort(sort: RunSort): void {
    this.runSort.set(sort);
    this.pickedRunsPage.set(1);
    this.expandedRunId.set(undefined);
    this.writeUrl();
  }

  goToRunsPage(page: number): void {
    this.pickedRunsPage.set(page);
    this.expandedRunId.set(undefined);
    this.writeUrl();
  }

  onSearch(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  resetRunFilters(): void {
    this.pickedDungeon.set(undefined);
    this.pickAffixes([]);
  }

  private pickAffixes(affixes: readonly MythicPlusAffix[]): void {
    this.pickedAffixes.set(affixesParam(affixes));
    this.pickedRunsPage.set(1);
    this.expandedRunId.set(undefined);
    this.writeUrl();
  }

  private characterRuns(runs: readonly MythicPlusRun[]): MythicPlusRun[] {
    const key = this.key();
    return key ? runs.filter(run => runIncludesCharacter(run, key)).sort(latestFirst) : [];
  }

  private inRunFilters(runs: MythicPlusRun[]): MythicPlusRun[] {
    const dungeon = this.selectedDungeon();
    const inDungeon = dungeon ? runs.filter(run => run.dungeon === dungeon.id) : runs;
    return runsWithAffixes(inDungeon, this.selectedAffixes());
  }

  private inSelectedSpec(runs: MythicPlusRun[]): MythicPlusRun[] {
    const spec = this.selectedSpec();
    const key = this.key();
    return spec
      ? runs.filter(run => run.roster.some(member => member.spec === spec && characterKey(member) === key))
      : runs;
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.mythicPlusData.season()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ index, runs, invalidRuns }) => {
          this.index.set(index);
          this.allRuns.set(runs);
          this.allInvalidRuns.set(invalidRuns);
          this.isLoading.set(false);
        },
        error: error => {
          console.error('Failed to load Mythic+ profile:', error);
          this.loadError.set(mythicPlusLoadError(error));
          this.isLoading.set(false);
        }
      });
  }
}
