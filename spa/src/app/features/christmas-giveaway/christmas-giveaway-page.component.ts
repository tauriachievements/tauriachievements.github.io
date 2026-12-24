import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataFileService } from '../../core/data-file.service';
import { setPageHeader } from '../../core/page-header';
import { getArmoryUrl } from '../../game/armory';
import { getClassColor } from '../../game/class-colors';
import { ROLE_FILTER_ICONS, ROLE_FILTER_LABELS, Role } from '../../game/wow';
import { LoadStateComponent } from '../../shared/load-state.component';
import {
  CHRISTMAS_GIVEAWAY_FILE,
  ChristmasGiveawayFile,
  GIVEAWAY_COLUMNS,
  GiveawayCharacter,
  GiveawayResult,
  GiveawaySortDirection,
  GiveawaySortKey,
  MAX_GIVEAWAY_PICKS,
  MIN_GIVEAWAY_PICKS,
  rankGiveaway,
  sortGiveaway
} from './christmas-giveaway';
import { GiveawayResultComponent } from './giveaway-result.component';

@Component({
  selector: 'app-christmas-giveaway-page',
  templateUrl: './christmas-giveaway-page.component.html',
  styleUrls: ['./christmas-giveaway-page.component.scss'],
  imports: [DecimalPipe, GiveawayResultComponent, LoadStateComponent],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChristmasGiveawayPageComponent {
  private readonly dataFiles = inject(DataFileService);
  private readonly destroyRef = inject(DestroyRef);

  readonly columns = GIVEAWAY_COLUMNS;
  readonly maxPicks = MAX_GIVEAWAY_PICKS;
  readonly file = signal<ChristmasGiveawayFile | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);
  readonly sortKey = signal<GiveawaySortKey>('achievementPoints');
  readonly sortDirection = signal<GiveawaySortDirection>('desc');
  readonly picked = signal<readonly GiveawayCharacter[]>([]);
  readonly results = signal<readonly GiveawayResult[] | undefined>(undefined);

  readonly characters = computed(() => sortGiveaway(this.file()?.characters ?? [], this.sortKey(), this.sortDirection()));
  readonly picksFull = computed(() => this.picked().length >= MAX_GIVEAWAY_PICKS);
  readonly canRank = computed(() => this.picked().length >= MIN_GIVEAWAY_PICKS);
  readonly raid = computed(() => this.file()?.raid);
  readonly lastEdited = computed(() => {
    const generatedAt = this.file()?.generatedAt;
    return generatedAt ? new Date(generatedAt) : undefined;
  });

  constructor() {
    setPageHeader(() => ({ lastEdited: this.lastEdited() }));
    this.loadData();
  }

  sortBy(key: GiveawaySortKey): void {
    if (this.sortKey() === key) {
      this.sortDirection.update(direction => direction === 'desc' ? 'asc' : 'desc');
      return;
    }
    this.sortKey.set(key);
    this.sortDirection.set('desc');
  }

  ariaSort(key: GiveawaySortKey): 'ascending' | 'descending' | null {
    if (this.sortKey() !== key) {
      return null;
    }
    return this.sortDirection() === 'desc' ? 'descending' : 'ascending';
  }

  sortLabel(column: { key: GiveawaySortKey; label: string }): string {
    const nextIsLowest = this.sortKey() === column.key && this.sortDirection() === 'desc';
    return `Sort by ${column.label}, ${nextIsLowest ? 'lowest' : 'highest'} first`;
  }

  togglePick(character: GiveawayCharacter): void {
    this.picked.update(picked => picked.includes(character)
      ? picked.filter(other => other !== character)
      : [...picked, character]);
  }

  clearPicks(): void {
    this.picked.set([]);
  }

  rank(): void {
    this.results.set(rankGiveaway(this.picked()));
  }

  closeResults(): void {
    this.results.set(undefined);
  }

  armoryUrl(character: GiveawayCharacter): string {
    return getArmoryUrl(character.name, character.realm);
  }

  classColor(character: GiveawayCharacter): string | null {
    return (character.classId && getClassColor(character.classId)) || null;
  }

  roleIcon(role: Role): string {
    return ROLE_FILTER_ICONS[role];
  }

  roleLabel(role: Role): string {
    return ROLE_FILTER_LABELS[role];
  }

  loadData(): void {
    this.isLoading.set(true);
    this.loadError.set(undefined);
    this.dataFiles.getJson<ChristmasGiveawayFile>(CHRISTMAS_GIVEAWAY_FILE)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: file => {
          this.file.set(file);
          this.isLoading.set(false);
        },
        error: error => {
          console.error('Failed to load the Christmas giveaway:', error);
          this.loadError.set('The giveaway could not be loaded.');
          this.isLoading.set(false);
        }
      });
  }
}
