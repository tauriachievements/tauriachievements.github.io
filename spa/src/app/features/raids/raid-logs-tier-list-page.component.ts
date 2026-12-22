import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ParamMap, RouterLink } from '@angular/router';
import { RaidDifficulty, RaidKillDetails, RaidLogsIndex } from './raid-logs.types';
import { defaultDifficulty } from './raid-logs';
import { scoresBySpecForKills } from './raid-scores';
import { SPEC_TOP_SCORES } from '../../shared/spec-charts/spec-performance';
import { FEW_PLAYERS, TIER_LIST_ROLES, describeTiers } from '../../shared/tier-list/tier-list';
import { SpecTierListComponent } from '../../shared/tier-list/spec-tier-list.component';
import { TierListDownloadComponent } from '../../shared/tier-list/tier-list-download.component';
import { raidTierList } from './raid-tier-list';
import { raidImageInfo } from './raid-tier-list-image';
import { RaidLogsDataService } from './raid-logs-data.service';
import { RaidDifficultySwitchComponent } from './raid-difficulty-switch.component';
import { LoadStateComponent } from '../../shared/load-state.component';
import { injectQueryParamMap, injectReplaceUrl } from '../../core/url-state';
import { setPageHeader } from '../../core/page-header';

@Component({
  selector: 'app-raid-logs-tier-list-page',
  imports: [RaidDifficultySwitchComponent, SpecTierListComponent, TierListDownloadComponent, LoadStateComponent, RouterLink],
  templateUrl: './raid-logs-tier-list-page.component.html',
  styleUrl: './raid-logs-tier-list-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidLogsTierListPageComponent implements OnInit {
  private readonly data = inject(RaidLogsDataService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly replaceUrl = injectReplaceUrl();
  private readonly queryParamMap = injectQueryParamMap();

  readonly topScores = SPEC_TOP_SCORES;
  readonly fewPlayers = FEW_PLAYERS;
  readonly tierRule = describeTiers();
  readonly index = signal<RaidLogsIndex | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly kills = signal<readonly RaidKillDetails[]>([]);
  readonly killsLoading = signal(false);
  readonly killsError = signal<string | undefined>(undefined);
  readonly lastEdited = computed(() => this.index()?.generatedAt);

  private readonly requestedDifficulty = signal(this.data.lastDifficulty());

  readonly difficulty = computed(() => {
    const difficulties = this.index()?.difficulties ?? [];
    return difficulties.find(difficulty => difficulty.slug === this.requestedDifficulty() && difficulty.kills > 0)
      ?? defaultDifficulty(difficulties);
  });

  readonly tierLists = computed(() => {
    const scores = scoresBySpecForKills(this.index()?.bosses ?? [], this.kills());
    const difficulty = this.difficulty()?.slug ?? '';
    return TIER_LIST_ROLES.map(({ role, title }) => raidTierList(scores, role, title, difficulty));
  });

  readonly hasLogs = computed(() => this.tierLists().some(list => list.characterCount > 0));

  readonly scope = computed(() => `on ${this.difficulty()?.name ?? ''}`);

  readonly imageInfo = computed(() => {
    const index = this.index();
    const difficulty = this.difficulty();
    return index && difficulty ? raidImageInfo(index.raid, difficulty) : undefined;
  });

  private killsRequest = 0;

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    this.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.applyUrl(params));
  }

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.data.index()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: index => {
          this.index.set(index);
          this.isLoading.set(false);
          this.retryKills();
        },
        error: error => {
          console.error('Failed to load the raid logs:', error);
          this.loadError.set('The raid logs could not be loaded.');
          this.isLoading.set(false);
        }
      });
  }

  setDifficulty(slug: string): void {
    if (slug === this.difficulty()?.slug) {
      return;
    }

    this.requestedDifficulty.set(slug);
    this.data.lastDifficulty.set(slug);
    this.writeUrl();
    this.retryKills();
  }

  retryKills(): void {
    const index = this.index();
    const difficulty = this.difficulty();
    if (index && difficulty) {
      this.loadKills(index, difficulty);
    }
  }

  private applyUrl(params: ParamMap): void {
    const requested = params.get('difficulty');
    if (!requested) {
      return;
    }

    const shown = this.difficulty();
    this.requestedDifficulty.set(requested);
    this.data.lastDifficulty.set(requested);
    if (this.difficulty() !== shown) {
      this.retryKills();
    }
  }

  private loadKills(index: RaidLogsIndex, difficulty: RaidDifficulty): void {
    const request = ++this.killsRequest;
    this.kills.set([]);
    this.killsLoading.set(true);
    this.killsError.set(undefined);

    this.data.difficultyKills(index, difficulty)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: kills => {
          if (request !== this.killsRequest) {
            return;
          }
          this.kills.set(kills);
          this.killsLoading.set(false);
        },
        error: error => {
          if (request !== this.killsRequest) {
            return;
          }
          console.error('Failed to load the raid rosters:', error);
          this.killsError.set('The raid rosters could not be loaded.');
          this.killsLoading.set(false);
        }
      });
  }

  private writeUrl(): void {
    this.replaceUrl({ difficulty: this.difficulty()?.slug ?? null });
  }
}
