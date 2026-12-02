import { DecimalPipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { DataFileService } from '../../core/data-file.service';
import { setPageHeader } from '../../core/page-header';
import { injectReplaceUrl } from '../../core/url-state';
import { getClassColor } from '../../game/class-colors';
import { CLASS_NAMES } from '../../game/wow';
import { LoadStateComponent } from '../../shared/load-state.component';
import { normalizeRatedBattlegrounds } from './rated-battleground-stats';
import { RATED_BG_ROSTER_FILE, RatedBgRosterFile, RosterPlayer, rosterPlayers } from './rated-bg-picker';
import {
  RATED_BG_LADDER_FILE,
  RATED_BG_SESSIONS_FILE,
  RatedBgLadderFile,
  RatedBgSession,
  RatedBgSessionsFile,
  RatedBgStatisticsSortDirection,
  RatedBgStatisticsSortKey,
  buildRatedBgStatistics,
  matchesInSession,
  matchesInSessions,
  readRatedBgSessions,
  sortRatedBgStatisticsRows
} from './rated-bg-statistics';

const SORT_COLUMNS: ReadonlyArray<{ key: RatedBgStatisticsSortKey; label: string; phoneLabel: string }> = [
  { key: 'games', label: 'Games', phoneLabel: 'Games' },
  { key: 'wins', label: 'Wins', phoneLabel: 'W' },
  { key: 'losses', label: 'Losses', phoneLabel: 'L' },
  { key: 'winRate', label: 'Win rate', phoneLabel: 'Win%' },
  { key: 'currentMmr', label: 'MMR', phoneLabel: 'MMR' },
  { key: 'currentRating', label: 'Rating', phoneLabel: 'Rating' }
];

@Component({
  selector: 'app-rated-bg-statistics-page',
  templateUrl: './rated-bg-statistics-page.component.html',
  styleUrls: ['./rated-bg-statistics-page.component.scss'],
  imports: [DecimalPipe, LoadStateComponent, PercentPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RatedBgStatisticsPageComponent {
  private readonly dataFiles = inject(DataFileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly replaceUrl = injectReplaceUrl();

  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly sessions = signal<readonly RatedBgSession[]>([]);
  readonly roster = signal<readonly RosterPlayer[]>([]);
  readonly ladder = signal<RatedBgLadderFile | undefined>(undefined);
  readonly matches = signal<ReturnType<typeof normalizeRatedBattlegrounds>>([]);
  readonly selectedSessionId = signal<string | undefined>(this.route.snapshot.queryParamMap.get('session') ?? undefined);
  readonly sortColumns = SORT_COLUMNS;
  readonly sortKey = signal<RatedBgStatisticsSortKey>('games');
  readonly sortDirection = signal<RatedBgStatisticsSortDirection>('desc');
  readonly selectedSession = computed(() => this.sessions().find(session => session.id === this.selectedSessionId()));
  readonly sessionSummaries = computed(() => this.sessions().map(session => ({
    ...session,
    matches: matchesInSession(this.matches(), session).length,
    range: formatSessionRange(session)
  })));
  readonly totalSessionMatches = computed(() => matchesInSessions(this.matches(), this.sessions()).length);
  readonly statistics = computed(() => {
    const ladder = this.ladder();
    const session = this.selectedSession();
    return ladder
      ? buildRatedBgStatistics(this.roster(), ladder, this.matches(), session ? [session] : this.sessions())
      : { matches: 0, rows: [] };
  });
  readonly sortedRows = computed(() =>
    sortRatedBgStatisticsRows(this.statistics().rows, this.sortKey(), this.sortDirection())
  );
  readonly viewTitle = computed(() => this.selectedSession()?.label ?? 'Every session');
  readonly viewNote = computed(() => {
    const session = this.selectedSession();
    const matches = `${this.statistics().matches} ${this.statistics().matches === 1 ? 'match' : 'matches'}`;
    return session
      ? `${matches} · ${formatSessionRange(session)}`
      : `${matches} across ${this.sessions().length} ${this.sessions().length === 1 ? 'session' : 'sessions'}`;
  });
  readonly lastEdited = computed(() => {
    const generatedAt = this.ladder()?.generatedAt;
    return generatedAt ? new Date(generatedAt) : undefined;
  });

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    forkJoin({
      roster: this.dataFiles.getJson<RatedBgRosterFile>(RATED_BG_ROSTER_FILE),
      ladder: this.dataFiles.getJson<RatedBgLadderFile>(RATED_BG_LADDER_FILE),
      matches: this.dataFiles.getJson<unknown>('rated-battlegrounds.json'),
      sessions: this.dataFiles.getJson<RatedBgSessionsFile>(RATED_BG_SESSIONS_FILE)
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        try {
          const sessions = readRatedBgSessions(data.sessions);
          this.sessions.set(sessions);
          this.roster.set(rosterPlayers(data.roster));
          this.ladder.set(data.ladder);
          this.matches.set(normalizeRatedBattlegrounds(data.matches));
          if (this.selectedSessionId() && !sessions.some(session => session.id === this.selectedSessionId())) {
            this.selectedSessionId.set(undefined);
            this.writeUrl();
          }
        } catch {
          this.loadError.set("Couldn't read the Rated BG statistics data.");
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.loadError.set("Couldn't load the Rated BG statistics data.");
        this.isLoading.set(false);
      }
    });
  }

  selectSession(sessionId: string | undefined): void {
    this.selectedSessionId.set(sessionId);
    this.writeUrl();
  }

  sortBy(key: RatedBgStatisticsSortKey): void {
    if (this.sortKey() === key) {
      this.sortDirection.update(direction => direction === 'desc' ? 'asc' : 'desc');
      return;
    }
    this.sortKey.set(key);
    this.sortDirection.set('desc');
  }

  ariaSort(key: RatedBgStatisticsSortKey): 'ascending' | 'descending' | null {
    if (this.sortKey() !== key) {
      return null;
    }
    return this.sortDirection() === 'desc' ? 'descending' : 'ascending';
  }

  className(classId: number): string {
    return CLASS_NAMES[classId] ?? 'Unknown class';
  }

  classColor(classId: number): string {
    return getClassColor(classId) ?? '#c7c7c7';
  }

  private writeUrl(): void {
    this.replaceUrl({ session: this.selectedSessionId() ?? null });
  }
}

function formatSessionRange(session: RatedBgSession): string {
  const date = new Intl.DateTimeFormat(undefined, {
    timeZone: 'Europe/Belgrade', month: 'short', day: 'numeric', year: 'numeric'
  }).format(new Date(session.start));
  const time = new Intl.DateTimeFormat(undefined, {
    timeZone: 'Europe/Belgrade', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  return `${date} · ${time.format(new Date(session.start))}–${time.format(new Date(session.end))}`;
}
