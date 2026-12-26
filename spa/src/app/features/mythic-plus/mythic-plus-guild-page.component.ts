import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, RouterLink } from '@angular/router';
import { of, switchMap, tap } from 'rxjs';
import { getGuildArmoryUrl } from '../../game/armory';
import { injectCompactViewport } from '../../shared/compact-viewport';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { GlideDirective } from '../../shared/motion/glide.directive';
import { MobileFilterToggleComponent } from '../../shared/mobile-filter-toggle.component';
import {
  MythicPlusAffix,
  MythicPlusIndex,
  MythicPlusRun,
  PlayerScore,
  characterKey,
  currentAffixWeek,
  currentPlayers,
  exportedAt,
  hasScanChanges,
  memberNameMatches,
  rankPlayers,
  runScoreColor,
  seasonScoreColors,
  standingChanges
} from './mythic-plus';
import { scoreColor, scoreTiers } from '../../shared/score-quality';
import {
  GuildLadderEntry,
  findGuild,
  guildLadder,
  guildLadderLink,
  guildRankChanges,
  inGuild
} from './mythic-plus-guild';
import { memberFilter, rolePlayerNoun } from './mythic-plus-leaderboard';
import { MythicPlusPlayersListComponent } from './mythic-plus-players-list.component';
import {
  characterParam,
  findCharacters,
  pageOfRank,
  parseCharacterParam
} from './mythic-plus-profile';
import {
  MYTHIC_PLUS_CARDS_PAGE_SIZE,
  MYTHIC_PLUS_CARDS_QUERY,
  MYTHIC_PLUS_PAGE_SIZE,
  PlayerRow,
  bestRunCells,
  ScoreGainScope,
  scoreGainMembers,
  scoreGains,
  toMemberView,
  viewScoreGain
} from './mythic-plus-views';
import { MythicPlusWeekAffixesComponent } from './mythic-plus-week-affixes.component';
import { MythicPlusSeasonSwitchComponent } from './mythic-plus-season-switch.component';
import { MythicPlusSeasonWaitingComponent } from './mythic-plus-season-waiting.component';
import { chosenSeason, seasonChoices, seasonParam } from './mythic-plus-seasons';
import { MythicPlusDataService, mythicPlusLoadError } from './mythic-plus-data.service';
import { CLASS_FILTER_OPTIONS, CLASS_NAMES, RoleFilter, parseClassId, parseRoleFilter, realmSlug } from '../../game/wow';
import { RoleFilterComponent } from '../../shared/role-filter.component';
import { parseSpecName, specFilterOptions } from '../../game/wow-specs';
import { injectReplaceUrl } from '../../core/url-state';
import { LoadStateComponent } from '../../shared/load-state.component';
import { NO_VALUE } from '../../shared/missing-value';
import { setPageHeader } from '../../core/page-header';
import { mythicPlusProfileLink } from '../../core/page-links';

type LadderPeriod = 'season' | 'week';

interface SummaryTile {
  label: string;
  value: string;
  note: string;
  color?: string;
  link?: string[];
}

const TOP_OVERALL = 100;

@Component({
  selector: 'app-mythic-plus-guild-page',
  imports: [
    RouterLink,
    MythicPlusPlayersListComponent,
    MythicPlusWeekAffixesComponent,
    MythicPlusSeasonSwitchComponent,
    MythicPlusSeasonWaitingComponent,
    FilterDropdownComponent,
    RoleFilterComponent,
    MobileFilterToggleComponent,
    GlideDirective,
    DecimalPipe,
    LoadStateComponent
  ],
  templateUrl: './mythic-plus-guild-page.component.html',
  styleUrl: './mythic-plus-guild-page.component.scss',
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusGuildPageComponent implements OnInit {
  private readonly mythicPlusData = inject(MythicPlusDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly replaceUrl = injectReplaceUrl();

  readonly cards = injectCompactViewport(MYTHIC_PLUS_CARDS_QUERY);
  private readonly pageSize = computed(() => this.cards() ? MYTHIC_PLUS_CARDS_PAGE_SIZE : MYTHIC_PLUS_PAGE_SIZE);
  readonly filtersOpen = signal(false);

  readonly index = signal<MythicPlusIndex | undefined>(undefined);
  readonly lastEdited = computed(() => exportedAt(this.index()));
  readonly allRuns = signal<readonly MythicPlusRun[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  private runsLoaded = false;

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  readonly urlRealm = computed(() => this.params().get('realm') ?? '');
  readonly urlGuild = computed(() => this.params().get('guild') ?? '');

  private readonly query = this.route.snapshot.queryParamMap;
  readonly period = signal<LadderPeriod>(this.query.get('period') === 'week' ? 'week' : 'season');
  private readonly seasonId = signal<string | undefined>(this.query.get('season') ?? undefined);
  readonly selectedDungeonId = signal<string | undefined>(this.query.get('dungeon') ?? undefined);
  readonly roleFilter = signal<RoleFilter | undefined>(parseRoleFilter(this.query.get('role')));
  readonly classFilter = signal<number | undefined>(this.roleFilter() ? undefined : parseClassId(this.query.get('class')));
  readonly specFilter = signal<string | undefined>(parseSpecName(this.classFilter(), this.query.get('spec')));
  readonly search = signal('');
  private readonly highlightParam = signal(parseCharacterParam(this.query.get('character')));
  private readonly limit = signal(this.pageSize());

  readonly classOptions = CLASS_FILTER_OPTIONS;

  readonly specOptions = computed(() => specFilterOptions(this.classFilter()));

  readonly activeFilterLabels = computed(() => {
    const classId = this.classFilter();
    return classId === undefined ? [] : [[this.specFilter(), CLASS_NAMES[classId]].filter(Boolean).join(' ')];
  });

  private readonly players = computed(() => currentPlayers(this.index()));

  readonly guild = computed(() =>
    findGuild(this.players().map(([, realm, guild]) => ({ realm, guild })), this.urlRealm(), this.urlGuild()));

  readonly realmName = computed(() => {
    const slug = realmSlug(this.urlRealm());
    return this.players().find(([, realm]) => realmSlug(realm) === slug)?.[1] ?? this.urlRealm();
  });

  readonly armoryUrl = computed(() => {
    const guild = this.guild();
    return guild && getGuildArmoryUrl(guild.name, guild.realm);
  });

  private readonly memberCount = computed(() => {
    const guild = this.guild();
    if (!guild) {
      return 0;
    }

    const isMember = inGuild(guild);
    return this.players().filter(([, realm, guildName]) => isMember({ realm, guild: guildName })).length;
  });

  readonly seasons = computed(() => seasonChoices(this.index()?.season));
  readonly season = computed(() => chosenSeason(this.seasons(), this.seasonId()));
  readonly upcomingSeason = computed(() => this.season()?.upcoming ? this.season() : undefined);

  readonly dungeons = computed(() => this.index()?.dungeons ?? []);
  readonly selectedDungeon = computed(() => this.dungeons().find(dungeon => dungeon.id === this.selectedDungeonId()));
  readonly ladderDungeons = computed(() => {
    const dungeon = this.selectedDungeon();
    return dungeon ? [dungeon] : this.dungeons();
  });

  private readonly affixesById = computed(() => new Map((this.index()?.affixes ?? []).map(affix => [affix.id, affix])));
  readonly affixWeek = computed(() => currentAffixWeek(this.allRuns()));
  readonly weekAffixes = computed(() => {
    const affixes = this.affixesById();
    return (this.affixWeek()?.affixes ?? [])
      .map(id => affixes.get(id))
      .filter((affix): affix is MythicPlusAffix => affix !== undefined);
  });

  private readonly scoreColors = computed(() => seasonScoreColors(this.index()));

  private readonly defaultScope = computed(() =>
    this.period() === 'season' && !this.selectedDungeon() && !this.roleFilter() && this.classFilter() === undefined);

  private readonly seasonRanking = computed(() => rankPlayers(this.allRuns()));

  private readonly scopeRuns = computed(() => {
    if (this.defaultScope()) {
      return this.allRuns();
    }

    const since = this.period() === 'week' ? this.affixWeek()?.since : undefined;
    const dungeon = this.selectedDungeon();
    return this.allRuns().filter(run =>
      (!dungeon || run.dungeon === dungeon.id) && (since === undefined || Date.parse(run.completedAt) >= since));
  });

  private readonly includedMember = computed(() =>
    memberFilter({ classId: this.classFilter(), spec: this.specFilter(), role: this.roleFilter() }));

  private readonly ranking = computed(() =>
    this.defaultScope() ? this.seasonRanking() : rankPlayers(this.scopeRuns(), this.includedMember()));

  readonly ladder = computed<GuildLadderEntry[]>(() => {
    const guild = this.guild();
    return guild ? guildLadder(this.ranking(), guild) : [];
  });

  readonly filteredLadder = computed(() => {
    const query = this.search();
    const ladder = this.ladder();
    return query.trim() ? ladder.filter(entry => memberNameMatches(entry.player.member, query)) : ladder;
  });

  readonly highlightKey = computed(() => {
    const wanted = this.highlightParam();
    const members = this.ladder().map(entry => entry.player.member);
    return wanted && findCharacters(members, wanted.realm, wanted.name).map(member => characterKey(member))[0];
  });

  private readonly shownCount = computed(() => {
    const key = this.highlightKey();
    const position = key ? this.filteredLadder().findIndex(entry => entry.player.key === key) + 1 : 0;
    const size = this.pageSize();
    return Math.max(this.limit(), Math.ceil(position / size) * size);
  });

  readonly nextRows = computed(() =>
    Math.min(this.pageSize(), Math.max(0, this.filteredLadder().length - this.shownCount())));

  private readonly rankChanges = computed(() => {
    const index = this.index();
    if (!hasScanChanges(index) || !this.defaultScope()) {
      return undefined;
    }

    const changes = standingChanges(index);
    return guildRankChanges(this.ladder().map(entry => ({
      key: entry.player.key,
      rank: entry.rank,
      previousOverallRank: changes.get(entry.player.key)?.previousRank
    })));
  });

  private readonly playerColor = computed(() => {
    const colors = this.scoreColors();
    if (this.selectedDungeon()) {
      return (score: number) => runScoreColor(score, colors);
    }

    const tiers = this.period() === 'week' ? scoreTiers(this.ranking().map(player => player.score)) : colors.tiers;
    return (score: number) => scoreColor(score, tiers);
  });

  readonly rows = computed<PlayerRow[]>(() => {
    const dungeons = this.ladderDungeons();
    const playerColor = this.playerColor();
    const changes = this.rankChanges();
    const overallChanges = standingChanges(this.index());
    const overallFilters = this.overallFilters();
    const pageSize = this.pageSize();
    const scoreChangeOf = (key: string) => changes?.has(key) ? overallChanges.get(key)?.score ?? 0 : 0;
    const shown = this.filteredLadder().slice(0, this.shownCount());
    const scope: ScoreGainScope = this.defaultScope() ? 'overall' : this.selectedDungeon() ? 'off' : 'filtered';
    const gains = scoreGains(
      this.scopeRuns(),
      scoreGainMembers(shown.map(({ player }) => player), overallChanges, scope),
      this.index()?.previousGeneratedAt,
      this.includedMember());

    const viewChange = (player: PlayerScore) => {
      const score = scope === 'filtered' ? viewScoreGain(player, gains.get(player.key)) : undefined;
      return score === undefined ? undefined : { score };
    };

    return shown.map(({ player, rank, overallRank, overallPosition }) => {
      const rankChange = changes?.get(player.key);
      const page = pageOfRank(overallPosition, pageSize);
      return {
        key: player.key,
        rank,
        member: toMemberView({ ...player.member, spec: player.primarySpec }),
        score: player.score,
        color: playerColor(player.score),
        change: rankChange === undefined ? viewChange(player) : { rank: rankChange, score: scoreChangeOf(player.key) },
        newSinceLastScan: !!changes && rankChange === undefined,
        overall: {
          rank: overallRank,
          queryParams: { ...overallFilters, character: characterParam(player.member), page: page > 1 ? page : undefined }
        },
        bests: bestRunCells(player, dungeons, gains.get(player.key))
      };
    });
  });

  private readonly overallFilters = computed<Params>(() => ({
    view: 'players',
    period: this.period() === 'week' ? 'week' : undefined,
    dungeon: this.selectedDungeon()?.id,
    role: this.roleFilter(),
    class: this.classFilter(),
    spec: this.specFilter()
  }));

  readonly noValue = NO_VALUE;
  readonly summary = computed<SummaryTile[]>(() => {
    const guild = this.guild();
    if (!guild) {
      return [];
    }

    const season = guildLadder(this.seasonRanking(), guild);
    const best = season[0];
    const inTop = season.filter(entry => entry.overallRank <= TOP_OVERALL).length;
    const members = this.memberCount();
    return [
      {
        label: 'Characters',
        value: members.toLocaleString('en-GB'),
        note: 'with a run this season'
      },
      {
        label: 'Best score',
        value: best ? best.player.score.toLocaleString('en-GB', { maximumFractionDigits: 1 }) : NO_VALUE,
        note: best ? best.player.member.name : '',
        color: best && scoreColor(best.player.score, this.scoreColors().tiers),
        link: best && mythicPlusProfileLink(best.player.member)
      },
      {
        label: `Top ${TOP_OVERALL}`,
        value: inTop.toLocaleString('en-GB'),
        note: inTop === 1 ? 'member overall' : 'members overall'
      }
    ];
  });

  readonly resultUnit = computed(() => this.filteredLadder().length === 1 ? 'member' : 'members');

  readonly emptyMessage = computed(() => {
    const guild = this.guild()?.name ?? '';
    const query = this.search().trim();
    const dungeon = this.selectedDungeon();
    const where = `${dungeon ? ` in ${dungeon.name}` : ''}${this.period() === 'week' ? ' this week' : ''}`;
    if (query) {
      return `No member of ${guild} matching "${query}".`;
    }

    const classId = this.classFilter();
    const role = this.roleFilter();
    const who = role ? rolePlayerNoun(role)
      : classId === undefined ? 'member' : [this.specFilter(), CLASS_NAMES[classId]].filter(Boolean).join(' ');
    return `No ${who} of ${guild} has a run${where || ' yet'}.`;
  });

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    effect(() => {
      const guild = this.guild();
      if (guild && (guild.name !== this.urlGuild() || realmSlug(guild.realm) !== this.urlRealm())) {
        untracked(() => this.writeUrl());
      }
    });
  }

  ngOnInit(): void {
    this.loadData();
  }

  pickSeason(seasonId: string): void {
    if (seasonId === this.season()?.id) {
      return;
    }

    this.seasonId.set(seasonId);
    if (this.upcomingSeason()) {
      this.period.set('season');
    }
    this.resetRows();
    if (!this.upcomingSeason() && !this.runsLoaded) {
      this.loadData();
    }
  }

  setPeriod(period: LadderPeriod): void {
    if (period === this.period()) {
      return;
    }
    this.period.set(period);
    this.resetRows();
  }

  selectDungeon(dungeonId: string | undefined): void {
    if (dungeonId === this.selectedDungeonId()) {
      return;
    }
    this.selectedDungeonId.set(dungeonId);
    this.resetRows();
  }

  showRoles(on: boolean): void {
    if (on === !!this.roleFilter()) {
      return;
    }
    this.roleFilter.set(on ? 'tank' : undefined);
    this.classFilter.set(undefined);
    this.specFilter.set(undefined);
    this.resetRows();
  }

  setRole(role: RoleFilter | undefined): void {
    if (!role || role === this.roleFilter()) {
      return;
    }
    this.roleFilter.set(role);
    this.resetRows();
  }

  setClassFilter(value: FilterDropdownValue): void {
    const classId = typeof value === 'number' ? value : undefined;
    if (classId === this.classFilter()) {
      return;
    }
    this.classFilter.set(classId);
    this.specFilter.set(undefined);
    this.resetRows();
  }

  setSpecFilter(value: FilterDropdownValue): void {
    const spec = typeof value === 'string' ? value : undefined;
    if (spec === this.specFilter()) {
      return;
    }
    this.specFilter.set(spec);
    this.resetRows();
  }

  resetFilters(): void {
    this.classFilter.set(undefined);
    this.specFilter.set(undefined);
    this.resetRows();
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
    this.limit.set(this.pageSize());
  }

  showMore(): void {
    this.limit.set(this.shownCount() + this.pageSize());
  }

  private resetRows(): void {
    this.limit.set(this.pageSize());
    this.writeUrl();
  }

  private writeUrl(): void {
    const guild = this.guild();
    if (!guild) {
      return;
    }

    const highlight = this.highlightParam();
    this.replaceUrl({
      season: seasonParam(this.season()),
      period: this.period() === 'week' && !this.upcomingSeason() ? 'week' : null,
      dungeon: this.selectedDungeon()?.id ?? null,
      role: this.roleFilter() ?? null,
      class: this.classFilter() ?? null,
      spec: this.specFilter() ?? null,
      character: highlight ? characterParam(highlight) : null
    }, { path: guildLadderLink(guild) });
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
            this.allRuns.set(season.runs);
            this.runsLoaded = true;
          }
          this.isLoading.set(false);
        },
        error: error => {
          console.error('Failed to load the Mythic+ guild ladder:', error);
          this.loadError.set(mythicPlusLoadError(error));
          this.isLoading.set(false);
        }
      });
  }
}
