import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, forkJoin, of } from 'rxjs';
import { getArmoryUrl } from '../../game/armory';
import { getClassCrestPath, getClassIconPath } from '../../game/classIconHelper';
import { getClassColor } from '../../game/class-colors';
import { dateLabel } from '../../shared/date-format';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { FilterDropdownComponent } from '../../shared/filter-dropdown.component';
import { FilterDropdownCoordinatorService } from '../../shared/filter-dropdown-coordinator.service';
import { FilterDropdownOption, FilterDropdownValue } from '../../shared/filter-dropdown.types';
import { GlideDirective } from '../../shared/motion/glide.directive';
import { RaidDifficultySwitchComponent } from './raid-difficulty-switch.component';
import { RaidKillChartComponent } from './raid-kill-chart.component';
import { KillHistory, RecordChange, RecordCheck, killHistory, recordChange } from './raid-kill-history';
import { killWeekPage, killWeeks } from './raid-kill-weeks';
import { RaidKillWeekComponent } from './raid-kill-week.component';
import { characterClears } from './raid-clears';
import {
  ITEM_QUALITY_COLORS,
  formatFightTime,
  formatPerSecond,
  raidBossLink
} from './raid-display';
import { raidGuildLink, raidLogLink } from '../../core/page-links';
import {
  RaidMetric,
  RankedScore,
  RankingFilter,
  bestStanding,
  bossBest,
  bossStanding,
  leaderboardRole,
  performanceQuality,
  rankScores,
  rankedSpecs,
  scoreCharacters
} from './raid-scores';
import {
  RaidBoss,
  RaidCharacter,
  RaidDifficulty,
  RaidKillDetails,
  RaidLogsIndex,
  RaidMember,
  RaidSpec
} from './raid-logs.types';
import { TraitProgress, bossesInKillOrder, characterKey, formerCharactersOf, logKey, traitProgress } from './raid-logs';
import { RaidLogsDataService } from './raid-logs-data.service';
import { CLASS_NAMES, ROLE_FILTER_ICONS, ROLE_FILTER_LABELS, realmSlug } from '../../game/wow';
import { injectReplaceUrl, parseInteger, parsePage } from '../../core/url-state';
import { PagerComponent } from '../../shared/pager.component';
import { LoadStateComponent } from '../../shared/load-state.component';
import { NO_VALUE } from '../../shared/missing-value';
import { setPageHeader } from '../../core/page-header';

interface Appearance {
  kill: RaidKillDetails;
  member: RaidMember;
}

export type RaidComparison = 'all' | 'class' | 'tank';

interface BossRow {
  boss: RaidBoss;
  kills: number;
  history: KillHistory;
  best?: Appearance;
  top: number;
  value: number;
  relative: number;
  rank?: number;
  ranked: number;
  record?: RecordChange;
  traits?: TraitProgress;
}

interface Loaded {
  difficulty: RaidDifficulty;
  bossKills: RaidKillDetails[][];
  key: string;
}

interface SummaryTile {
  label: string;
  value: string;
  note: string;
}

interface ClassOption {
  classId: number;
  formerClassId?: number;
  active: boolean;
}

const NOT_RANKED = 'Earlier character, not ranked';

@Component({
  selector: 'app-raid-logs-character-page',
  imports: [
    RouterLink,
    FilterDropdownComponent,
    RaidDifficultySwitchComponent,
    RaidKillChartComponent,
    RaidKillWeekComponent,
    GlideDirective,
    DateLabelPipe,
    DecimalPipe,
    LoadStateComponent,
    NgTemplateOutlet,
    PagerComponent
  ],
  templateUrl: './raid-logs-character-page.component.html',
  styleUrl: './raid-logs-character-page.component.scss',
  providers: [FilterDropdownCoordinatorService],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidLogsCharacterPageComponent {
  readonly logKey = logKey;

  private readonly data = inject(RaidLogsDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly replaceUrl = injectReplaceUrl();

  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });

  readonly index = signal<RaidLogsIndex | undefined>(undefined);
  readonly loaded = signal<Loaded | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly lastEdited = computed(() => this.index()?.generatedAt);

  private readonly requestedDifficulty = signal(this.route.snapshot.queryParamMap.get('difficulty') ?? undefined);
  private readonly pickedMetric = signal<RaidMetric | undefined>(parseMetric(this.route.snapshot.queryParamMap.get('metric')));
  private readonly requestedComparison = signal<RaidComparison>(parseComparison(this.route.snapshot.queryParamMap.get('compare')));
  private readonly pickedSpec = signal(parseInteger(this.route.snapshot.queryParamMap.get('spec')));
  private readonly requestedClass = signal(parseClass(this.route.snapshot.queryParamMap.get('class')));
  readonly predict = signal(this.route.snapshot.queryParamMap.get('predict') === '1');
  private readonly page = signal(parsePage(this.route.snapshot.queryParamMap.get('page')));
  private readonly now = Date.now();

  private readonly classes = computed(() => {
    const index = this.index();
    const params = this.params();
    return index && formerCharactersOf(index, params.get('realm') ?? '', params.get('name') ?? '');
  });

  readonly formerClass = computed(() => {
    const requested = this.requestedClass();
    return requested !== undefined && this.classes()?.formerClassIds.includes(requested) ? requested : undefined;
  });

  readonly classOptions = computed<ClassOption[]>(() => {
    const classes = this.classes();
    const viewed = this.formerClass();
    return classes
      ? [undefined, ...classes.formerClassIds].map(formerClassId => ({
        classId: formerClassId ?? classes.classId,
        formerClassId,
        active: formerClassId === viewed
      }))
      : [];
  });

  readonly appearances = computed<Appearance[]>(() => {
    const loaded = this.loaded();
    return loaded ? this.appearancesIn(loaded.bossKills.flat(), loaded.key) : [];
  });

  readonly character = computed(() => latestFirst(this.appearances())[0]?.member.character);

  readonly comparedClass = computed(() => this.comparison() === 'class' ? this.character()?.classId : undefined);

  readonly ownClass = computed(() => {
    const classId = this.character()?.classId;
    return classId === undefined ? '' : CLASS_NAMES[classId] ?? 'Character';
  });
  readonly classPlural = computed(() => `${this.ownClass()}s`);

  private readonly comparableSpecs = computed(() => {
    const index = this.index();
    return index ? rankedSpecs(index.specs, this.character()?.classId, this.metric()) : [];
  });

  private readonly tanksComparable = computed(() =>
    this.metric() === 'dps' && this.comparableSpecs().some(spec => spec.role === 'tank'));

  readonly comparison = computed<RaidComparison>(() => {
    const requested = this.requestedComparison();
    return requested === 'tank' && !this.tanksComparable() ? 'all' : requested;
  });

  readonly comparedSpec = computed<RaidSpec | undefined>(() => {
    const specId = this.pickedSpec();
    return this.comparison() === 'class' ? this.comparableSpecs().find(spec => spec.id === specId) : undefined;
  });

  readonly comparedMember = computed(() => this.comparison() === 'tank'
    ? ROLE_FILTER_LABELS.tank
    : [this.comparedSpec()?.name, this.ownClass()].filter(Boolean).join(' '));
  readonly comparedPlural = computed(() => `${this.comparedMember()}s`);

  readonly comparisonOptions = computed<FilterDropdownOption[]>(() => {
    const classId = this.character()?.classId;
    return classId === undefined ? [] : [
      { value: undefined, label: 'All players' },
      ...this.tanksComparable() ? [{ value: 'tank', label: `All ${ROLE_FILTER_LABELS.tank}s`, icon: ROLE_FILTER_ICONS.tank }] : [],
      { value: 'class', label: `All ${this.classPlural()}`, icon: getClassIconPath(classId), color: getClassColor(classId) },
      ...this.comparableSpecs().map(spec => ({ value: spec.id, label: spec.name, icon: spec.icon }))
    ];
  });

  readonly comparisonValue = computed<FilterDropdownValue>(() => {
    const comparison = this.comparison();
    return comparison === 'class' ? this.comparedSpec()?.id ?? 'class' : comparison === 'tank' ? 'tank' : undefined;
  });

  readonly comparisonWidthLabels = computed(() => this.comparisonOptions().map(option => option.label));

  readonly columnTitles = computed(() => this.comparison() !== 'all'
    ? { relative: `The best kill against the best any ${this.comparedMember()} did on the boss`, rank: `Among every ${this.comparedMember()}'s best kill of the boss` }
    : { relative: 'The best kill against the best anyone did on the boss', rank: "Among every character's best kill of the boss" });

  readonly bossQueryParams = computed(() => ({
    difficulty: this.loaded()?.difficulty.slug,
    tab: this.metric(),
    role: this.comparison() === 'tank' ? 'tank' : null,
    class: this.comparedClass() ?? null,
    spec: this.comparedSpec()?.id ?? null
  }));

  readonly missingComparison = computed(() => this.comparison() === 'tank' ? ROLE_FILTER_LABELS.tank : this.comparedSpec()?.name);

  private readonly comparedFilter = computed<RankingFilter>(() => {
    switch (this.comparison()) {
      case 'tank':
        return { role: 'tank' };
      case 'class':
        return { classId: this.character()?.classId, specId: this.comparedSpec()?.id };
      default:
        return {};
    }
  });

  readonly mainSpec = computed<RaidSpec | undefined>(() => {
    const counts = new Map<RaidSpec, number>();
    for (const { member } of latestFirst(this.appearances())) {
      if (member.spec) {
        counts.set(member.spec, (counts.get(member.spec) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  });

  readonly metric = computed<RaidMetric>(() => this.pickedMetric() ?? (this.mainSpec()?.role === 'healer' ? 'hps' : 'dps'));

  private readonly scoreRole = computed(() =>
    leaderboardRole(this.metric(), latestFirst(this.appearances()).flatMap(({ member }) => member.spec ? [member.spec] : [])));

  private readonly scores = computed<RankedScore[]>(() => {
    const loaded = this.loaded();
    const index = this.index();
    return loaded && index ? rankScores(scoreCharacters(index.bosses, loaded.bossKills, this.scoreRole())) : [];
  });

  readonly score = computed(() => {
    const key = this.loaded()?.key;
    return this.formerClass() === undefined ? this.scores().find(entry => characterKey(entry.character) === key) : undefined;
  });

  readonly bossRows = computed<BossRow[]>(() => {
    const loaded = this.loaded();
    const index = this.index();
    if (!loaded || !index) {
      return [];
    }

    const metric = this.metric();
    const filter = this.comparedFilter();
    const earlier = this.formerClass() !== undefined;
    return bossesInKillOrder(index.bosses).map(boss => {
      const kills = loaded.bossKills[boss.index] ?? [];
      const own = this.appearances().filter(appearance => appearance.kill.boss === boss);
      const history = killHistory(own, metric, filter);
      const best = history.best;
      const standing = best && !earlier ? bossStanding(kills, metric, loaded.key, filter) : undefined;
      const top = best ? bossBest(kills, metric, filter) : 0;
      return {
        boss,
        kills: own.length,
        history,
        best,
        top,
        value: best?.value ?? 0,
        relative: standing?.relative ?? (best && top > 0 ? best.value / top : 0),
        rank: standing?.rank,
        ranked: standing?.ranked ?? 0,
        record: history.check && recordChange(history.check.change),
        traits: traitProgress(history.kills.map(kill => kill.member))
      };
    });
  });

  readonly openBoss = signal<string | undefined>(undefined);

  readonly referenceLabel = computed(() => this.comparison() !== 'all' ? `#1 ${this.comparedMember()}` : '#1');

  private readonly clears = computed(() => {
    const index = this.index();
    const loaded = this.loaded();
    return index && loaded ? characterClears(index.clears, loaded.difficulty, this.appearances().map(({ kill }) => kill)) : [];
  });

  readonly history = computed(() => killWeekPage(killWeeks(this.appearances(), ({ kill }) => kill, this.clears()), this.page(), this.now));
  readonly bossCount = computed(() => this.index()?.bosses.length ?? 0);

  readonly summary = computed<SummaryTile[]>(() => {
    const rows = this.bossRows();
    const killed = rows.filter(row => row.kills > 0);
    const bestRank = bestStanding(rows);
    const latest = latestFirst(this.appearances())[0];
    const spec = this.mainSpec();
    const score = this.score();
    const byClass = this.comparison() === 'class';
    const narrowed = this.comparison() !== 'all';
    const unranked = this.formerClass() === undefined ? 'No ranked kill' : NOT_RANKED;
    return [
      { label: 'Bosses killed', value: `${killed.length}/${rows.length}`, note: `${this.appearances().length} kills` },
      {
        label: `${ROLE_FILTER_LABELS[this.scoreRole()]} score`,
        value: score ? score.score.toLocaleString('en-US') : NO_VALUE,
        note: score
          ? `#${score.rank.toLocaleString('en-US')} of ${this.scores().length.toLocaleString('en-US')} ${byClass ? 'among all players' : 'on the leaderboard'}`
          : unranked
      },
      {
        label: `Best ${this.metric() === 'hps' ? 'healing' : 'damage'} rank`,
        value: bestRank ? `#${bestRank.rank?.toLocaleString('en-US')}` : NO_VALUE,
        note: bestRank
          ? `${bestRank.boss.shortName}, of ${bestRank.ranked.toLocaleString('en-US')}${narrowed ? ` ${this.comparedPlural()}` : ''}`
          : unranked
      },
      { label: 'Main spec', value: spec?.name ?? NO_VALUE, note: spec ? CLASS_NAMES[spec.classId] ?? '' : '' },
      { label: 'Item level', value: latest ? String(latest.member.itemLevel) : NO_VALUE, note: 'At the latest kill' },
      { label: 'Traits', value: latest?.member.traits === undefined ? NO_VALUE : String(latest.member.traits), note: 'At the latest kill' }
    ];
  });

  readonly armoryUrl = computed(() => {
    const character = this.character();
    return character && !character.former ? getArmoryUrl(character.name, character.realm) : undefined;
  });

  readonly logLink = raidLogLink;
  readonly noValue = NO_VALUE;
  readonly bossLink = raidBossLink;
  readonly guildLink = raidGuildLink;
  readonly classIcon = getClassIconPath;
  readonly classCrest = getClassCrestPath;
  readonly formatFightTime = formatFightTime;
  readonly formatPerSecond = formatPerSecond;
  readonly className = (classId: number) => CLASS_NAMES[classId] ?? '';

  private subscription?: Subscription;

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    effect(() => {
      this.params();
      untracked(() => this.loadData());
    });
  }

  loadData(keepLooking = false): void {
    this.subscription?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.subscription = this.data.index()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: index => {
          this.index.set(index);
          const withKills = [...index.difficulties].reverse().filter(difficulty => difficulty.kills > 0);
          const requested = withKills.find(difficulty => difficulty.slug === this.requestedDifficulty());
          const order = !requested ? withKills
            : keepLooking ? [requested, ...withKills.filter(difficulty => difficulty !== requested)]
              : [requested];
          this.loadDifficulty(index, order);
        },
        error: error => this.fail(error)
      });
  }

  setDifficulty(slug: string): void {
    this.requestedDifficulty.set(slug);
    this.page.set(1);
    this.writeUrl();
    this.loadData();
  }

  setFormerClass(classId: number | undefined): void {
    if (classId === this.formerClass()) {
      return;
    }

    this.requestedClass.set(classId);
    this.pickedSpec.set(undefined);
    this.page.set(1);
    this.writeUrl();
    this.loadData(true);
  }

  goToPage(page: number): void {
    this.page.set(page);
    this.writeUrl();
  }

  setMetric(metric: RaidMetric): void {
    this.pickedMetric.set(metric);
    this.requestedComparison.set(this.comparison());
    this.pickedSpec.set(this.comparedSpec()?.id);
    this.writeUrl();
  }

  setComparison(value: FilterDropdownValue): void {
    this.requestedComparison.set(value === undefined ? 'all' : value === 'tank' ? 'tank' : 'class');
    this.pickedSpec.set(typeof value === 'number' ? value : undefined);
    this.writeUrl();
  }

  togglePrediction(): void {
    this.predict.update(predict => !predict);
    this.writeUrl();
  }

  toggleBoss({ boss, best }: BossRow): void {
    if (best) {
      this.openBoss.update(open => open === boss.slug ? undefined : boss.slug);
    }
  }

  recordTitle({ latest, record }: RecordCheck): string {
    const day = (at: number) => dateLabel(at, 'day');
    return `Latest kill, ${day(latest.kill.killedAt)}: ${formatPerSecond(latest.value)}. Best kill before it, ${day(record.kill.killedAt)}: ${formatPerSecond(record.value)}.`;
  }

  classColor(classId: number): string {
    return getClassColor(classId) ?? '#e0e0e0';
  }

  qualityColor(relative: number): string {
    return ITEM_QUALITY_COLORS[performanceQuality(relative)];
  }

  percent(relative: number): string {
    return `${Math.floor(relative * 100)}%`;
  }

  private loadDifficulty(index: RaidLogsIndex, order: RaidDifficulty[]): void {
    const [difficulty, ...rest] = order;
    if (!difficulty) {
      this.loaded.set(undefined);
      this.loadError.set('This character has no kills in the raid logs.');
      this.isLoading.set(false);
      return;
    }

    const files = index.bosses.map(boss => this.data.bossKills(index, boss, difficulty));
    this.subscription = (files.length ? forkJoin(files) : of([]))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: bossKills => {
          const key = this.findCharacterKey(bossKills);
          if (!key && rest.length) {
            this.loadDifficulty(index, rest);
            return;
          }

          if (!key) {
            this.loaded.set(undefined);
            this.loadError.set(`This character has no ${difficulty.name} kills in the raid logs.`);
            this.isLoading.set(false);
            return;
          }

          if (this.requestedDifficulty() !== undefined && this.requestedDifficulty() !== difficulty.slug) {
            this.requestedDifficulty.set(difficulty.slug);
            this.page.set(1);
            this.writeUrl();
          }
          this.loaded.set({ difficulty, bossKills, key });
          this.isLoading.set(false);
        },
        error: error => this.fail(error)
      });
  }

  private findCharacterKey(bossKills: RaidKillDetails[][]): string | undefined {
    const realm = realmSlug(this.params().get('realm') ?? '');
    const name = this.params().get('name') ?? '';
    const exact = `${realm}/${name}`;
    const folded = exact.toLocaleLowerCase();
    let caseless: string | undefined;

    for (const kills of bossKills) {
      for (const kill of kills) {
        for (const member of kill.members) {
          if (!this.isViewed(member.character)) {
            continue;
          }
          const key = characterKey(member.character);
          if (key === exact) {
            return key;
          }
          if (!caseless && key.toLocaleLowerCase() === folded) {
            caseless = key;
          }
        }
      }
    }

    return caseless;
  }

  private appearancesIn(kills: readonly RaidKillDetails[], key: string): Appearance[] {
    return kills.flatMap(kill => kill.members
      .filter(member => this.isViewed(member.character) && characterKey(member.character) === key)
      .map(member => ({ kill, member })));
  }

  private isViewed(character: RaidCharacter): boolean {

    const formerClass = this.formerClass();
    return formerClass === undefined ? !character.former : !!character.former && character.classId === formerClass;
  }

  private fail(error: unknown): void {
    console.error('Failed to load the character:', error);
    this.loadError.set('The raid logs could not be loaded.');
    this.isLoading.set(false);
  }

  private writeUrl(): void {
    this.replaceUrl({
      difficulty: this.requestedDifficulty() ?? null,
      metric: this.pickedMetric() ?? null,
      compare: this.comparison() === 'all' ? null : this.comparison(),
      spec: this.comparedSpec()?.id ?? null,
      class: this.formerClass() ?? null,
      predict: this.predict() ? 1 : null,
      page: this.history().page > 1 ? this.history().page : null
    });
  }
}

function latestFirst(appearances: readonly Appearance[]): Appearance[] {
  return [...appearances].sort((a, b) => b.kill.killedAt - a.kill.killedAt);
}

function parseMetric(value: string | null): RaidMetric | undefined {
  return value === 'dps' || value === 'hps' ? value : undefined;
}

function parseComparison(value: string | null): RaidComparison {
  return value === 'class' || value === 'tank' ? value : 'all';
}

function parseClass(value: string | null): number | undefined {
  const classId = Number(value);
  return value && Number.isInteger(classId) ? classId : undefined;
}
