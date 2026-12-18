import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, Subscription, catchError, combineLatest, of, throwError } from 'rxjs';
import { DataFileService } from '../../core/data-file.service';
import { setPageHeader } from '../../core/page-header';
import { characterSegment } from '../../core/page-links';
import { getLocalTimeZoneLabel } from '../../core/time-zone-label';
import { injectQueryParamMap, injectReplaceUrl, parsePage } from '../../core/url-state';
import { getArmoryUrl } from '../../game/armory';
import { getClassColor } from '../../game/class-colors';
import { getClassCrestPath } from '../../game/classIconHelper';
import { getRaceIconPath } from '../../game/raceIconHelper';
import { CLASS_NAMES, RACE_NAMES, realmFromSlug } from '../../game/wow';
import { CharacterTabsComponent } from '../../shared/character-tabs.component';
import { GlideDirective } from '../../shared/motion/glide.directive';
import { SkeletonComponent } from '../../shared/skeleton.component';
import { rankChangeLabel, signedChange, valueChangeLabel } from '../../shared/scan-change';
import { ArenaActivityHeatmapComponent } from './arena-activity-heatmap.component';
import {
  ArenaCharacterData,
  ArenaPerson,
  arenaCharacterFile,
  arenaCharacterLink,
  arenaStanding,
  findArenaCharacter,
  gamesIn
} from './arena-character';
import { ArenaCharacterMatchesComponent } from './arena-character-matches.component';
import {
  activityGrid,
  arenaHighlights,
  arenaPerformance,
  arenaRecord,
  arenaStreaks,
  classMatchups,
  compMatchups,
  enemyComps,
  favouriteTarget,
  mapStats,
  nemesis,
  opponentStats,
  ownComps,
  partnerStats,
  ratingHistory,
  specStats,
  teamStats
} from './arena-character-stats';
import {
  WEEKDAY_NAMES,
  arenaCharacterUrlParams,
  classRows,
  compRows,
  defaultArenaBracket,
  formatCompact,
  highlightCards,
  mapRows,
  matchupGroupView,
  specIcon,
  specRows,
  streakLabel
} from './arena-character-views';
import { ARENA_BRACKETS, ArenaBracket, ArenaLadderFile, getArenaLadderFile, parseArenaBracket } from './arena-games';
import { ArenaPeopleListComponent } from './arena-people-list.component';
import { ArenaRatingChartComponent } from './arena-rating-chart.component';
import { ArenaWinRateListComponent } from './arena-win-rate-list.component';

const PARTNERS_SHOWN = 8;
const TEAMS_SHOWN = 5;
const OPPONENTS_SHOWN = 6;
const COMPS_SHOWN = 5;
const MATCHUP_COMPS_SHOWN = 4;
const MATCHUPS_SHOWN = 6;

@Component({
  selector: 'app-arena-character-page',
  templateUrl: './arena-character-page.component.html',
  styleUrls: ['./arena-character-page.component.scss', './arena-character-page.component.phone.scss'],
  imports: [
    CharacterTabsComponent,
    ArenaActivityHeatmapComponent,
    ArenaCharacterMatchesComponent,
    ArenaPeopleListComponent,
    ArenaRatingChartComponent,
    ArenaWinRateListComponent,
    DatePipe,
    DecimalPipe,
    GlideDirective,
    PercentPipe,
    RouterLink,
    SkeletonComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ArenaCharacterPageComponent implements OnInit {
  private readonly dataFiles = inject(DataFileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly replaceUrl = injectReplaceUrl();
  private readonly queryParamMap = injectQueryParamMap();
  private loadingCharacter?: Subscription;
  private loadingLadder?: Subscription;

  readonly brackets = ARENA_BRACKETS;
  readonly days = WEEKDAY_NAMES;
  readonly realmParam = signal('');
  readonly nameParam = signal('');
  private readonly addressSegment = signal('');
  readonly requestedBracket = signal<ArenaBracket | undefined>(undefined);
  readonly page = signal(1);
  readonly data = signal<ArenaCharacterData | null | undefined>(undefined);
  readonly ladder = signal<ArenaLadderFile | undefined>(undefined);
  readonly ladderBracket = signal<ArenaBracket | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);

  readonly realm = computed(() => realmFromSlug(this.realmParam()));
  readonly profileCharacter = computed(() => ({ name: this.nameParam(), realm: this.realmParam() }));
  readonly character = computed(() => {
    const data = this.data();
    const realm = this.realm();
    return data && realm ? findArenaCharacter(data, realm, this.nameParam()) : undefined;
  });
  readonly recordedGames = computed(() => {
    const character = this.character();
    return {
      '2v2': character ? gamesIn(character, '2v2').length : 0,
      '3v3': character ? gamesIn(character, '3v3').length : 0
    };
  });
  readonly defaultBracket = computed(() => defaultArenaBracket(this.recordedGames()));
  readonly bracket = computed(() => this.requestedBracket() ?? this.defaultBracket());
  readonly standing = computed(() => {
    const ladder = this.ladder();
    const realm = this.realm();
    return ladder && realm && this.ladderBracket() === this.bracket() ? arenaStanding(ladder, realm, this.nameParam()) : undefined;
  });
  readonly person = computed<ArenaPerson | undefined>(() => {
    const player = this.standing()?.player;
    return this.character()?.person
      ?? (player && { name: player.name, realm: player.realm, classId: player.class, race: player.race, gender: player.gender, faction: player.faction, guild: player.guild });
  });

  readonly games = computed(() => {
    const character = this.character();
    return character ? gamesIn(character, this.bracket()) : [];
  });
  readonly record = computed(() => arenaRecord(this.games()));
  readonly history = computed(() => ratingHistory(this.games()));
  readonly streaks = computed(() => arenaStreaks(this.games()));
  readonly partners = computed(() => partnerStats(this.games()).slice(0, PARTNERS_SHOWN));
  readonly teams = computed(() => (this.bracket() === '3v3' ? teamStats(this.games()).slice(0, TEAMS_SHOWN) : []));
  private readonly opponents = computed(() => opponentStats(this.games()));
  readonly mostFaced = computed(() => this.opponents().slice(0, OPPONENTS_SHOWN));
  readonly nemesis = computed(() => nemesis(this.opponents()));
  readonly favouriteTarget = computed(() => favouriteTarget(this.opponents()));
  readonly ownComps = computed(() => compRows(ownComps(this.games()).slice(0, COMPS_SHOWN)));
  readonly enemyComps = computed(() => compRows(enemyComps(this.games()).slice(0, COMPS_SHOWN)));
  readonly matchupGroups = computed(() =>
    compMatchups(this.games()).slice(0, MATCHUP_COMPS_SHOWN).map(group => matchupGroupView(group, MATCHUPS_SHOWN))
  );
  readonly classes = computed(() => classRows(classMatchups(this.games())));
  readonly maps = computed(() => mapRows(mapStats(this.games())));
  readonly specs = computed(() => specRows(specStats(this.games())));
  readonly activity = computed(() => activityGrid(this.games()));
  readonly performance = computed(() => arenaPerformance(this.games()));
  readonly highlights = computed(() => highlightCards(arenaHighlights(this.games())));

  readonly classColor = computed(() => getClassColor(this.person()?.classId ?? 0) ?? '#e0e0e0');
  readonly scannedAt = computed(() => {
    const scannedAt = this.character()?.scannedAt;
    return scannedAt ? new Date(scannedAt) : undefined;
  });
  readonly timeZoneLabel = computed(() => getLocalTimeZoneLabel(new Date()));

  readonly getArmoryUrl = getArmoryUrl;
  readonly crest = getClassCrestPath;
  readonly compact = formatCompact;
  readonly signed = signedChange;
  readonly streakLabel = streakLabel;
  readonly rankChangeLabel = rankChangeLabel;
  readonly specIcon = specIcon;
  readonly link = arenaCharacterLink;

  constructor() {
    setPageHeader(() => ({ lastEdited: this.scannedAt() }));
  }

  ngOnInit(): void {
    combineLatest([this.route.paramMap, this.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, query]) => {
        const realm = params.get('realm') ?? '';
        const name = params.get('name') ?? '';
        this.addressSegment.set(params.get('character') ?? '');
        this.requestedBracket.set(query.has('bracket') ? parseArenaBracket(query.get('bracket')) : undefined);
        this.page.set(parsePage(query.get('page')));
        if (realm !== this.realmParam() || name.toLowerCase() !== this.nameParam().toLowerCase()) {
          this.realmParam.set(realm);
          this.nameParam.set(name);
          this.loadData();
        } else if (this.ladderBracket() !== this.bracket()) {
          this.loadLadder();
        }
      });
  }

  loadData(): void {
    const realm = this.realm();
    this.loadingCharacter?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.data.set(undefined);

    const file: Observable<ArenaCharacterData | null> = realm
      ? this.dataFiles.getJson<ArenaCharacterData>(arenaCharacterFile(realm, this.nameParam())).pipe(
        catchError((error: unknown) => (error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error)))
      )
      : of(null);

    this.loadingCharacter = file.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.data.set(data);
        this.writeCanonicalUrl();
        this.loadLadder();
      },
      error: (error: unknown) => {
        console.error('Failed to load the arena character:', error);
        this.loadError.set('The arena data could not be loaded. Please try again.');
        this.isLoading.set(false);
      }
    });
  }

  selectBracket(bracket: ArenaBracket): void {
    if (bracket === this.bracket()) {
      return;
    }
    this.requestedBracket.set(bracket);
    this.page.set(1);
    this.writeUrl();
    this.loadLadder();
  }

  goToPage(page: number): void {
    this.page.set(page);
    this.writeUrl();
  }

  dayLabel(day: number | undefined): string {
    return day === undefined ? '-' : `${this.days[day]}s`;
  }

  hourLabel(hour: number | undefined): string {
    return hour === undefined ? '-' : `${String(hour).padStart(2, '0')}:00`;
  }

  colorOf(classId: number): string {
    return getClassColor(classId) ?? '#e0e0e0';
  }

  className(person: ArenaPerson): string {
    return CLASS_NAMES[person.classId] ?? '';
  }

  raceIcon(person: ArenaPerson): { src: string; title: string } | undefined {
    const name = RACE_NAMES[person.race];
    return name ? { src: getRaceIconPath(person.race, person.gender), title: name } : undefined;
  }

  ratingChangeLabel(change: number): string {
    return valueChangeLabel(change, 'rating');
  }

  bracketQueryParams(): Record<string, string> | null {
    return this.bracket() === '3v3' ? { bracket: '3v3' } : null;
  }

  date(start: number): Date {
    return new Date(start * 1000);
  }

  private loadLadder(): void {
    const bracket = this.bracket();
    this.loadingLadder?.unsubscribe();
    this.ladder.set(undefined);
    this.ladderBracket.set(undefined);

    this.loadingLadder = this.dataFiles.getJson<ArenaLadderFile>(getArenaLadderFile(bracket))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ladder => {
          this.ladder.set(ladder);
          this.ladderBracket.set(bracket);
          this.isLoading.set(false);
        },
        error: (error: unknown) => {
          console.error(`Failed to load the rated ${bracket} arena ladder:`, error);
          this.loadError.set('The arena data could not be loaded. Please try again.');
          this.isLoading.set(false);
        }
      });
  }

  private writeUrl(): void {
    this.replaceUrl(arenaCharacterUrlParams({ bracket: this.bracket(), defaultBracket: this.defaultBracket(), page: this.page() }));
  }

  private writeCanonicalUrl(): void {
    const person = this.character()?.person;
    if (person && characterSegment(person) !== this.addressSegment()) {
      this.nameParam.set(person.name);
      this.addressSegment.set(characterSegment(person));
      this.replaceUrl(
        arenaCharacterUrlParams({ bracket: this.bracket(), defaultBracket: this.defaultBracket(), page: this.page() }),
        { path: arenaCharacterLink(person) }
      );
    }
  }
}
