import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { DataFileService } from '../../core/data-file.service';
import { setPageHeader } from '../../core/page-header';
import { characterLink } from '../../core/page-links';
import { getClassColor } from '../../game/class-colors';
import { getClassCrestPath } from '../../game/classIconHelper';
import { realmFromSlug } from '../../game/wow';
import { CharacterTabsComponent } from '../../shared/character-tabs.component';
import { LoadStateComponent } from '../../shared/load-state.component';
import {
  CharacterSummaryFile,
  arenaRows,
  characterSummaryFile,
  findCharacterSummary,
  identityLine,
  mythicPlusCard,
  raidCard
} from './character-summary';

@Component({
  selector: 'app-character-overview-page',
  templateUrl: './character-overview-page.component.html',
  styleUrls: ['./character-overview-page.component.scss'],
  imports: [CharacterTabsComponent, DecimalPipe, LoadStateComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CharacterOverviewPageComponent {
  private readonly dataFiles = inject(DataFileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  private loading?: Subscription;

  readonly urlName = computed(() => this.params().get('name') ?? '');
  readonly realm = computed(() => realmFromSlug(this.params().get('realm') ?? ''));
  readonly file = signal<CharacterSummaryFile | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | undefined>(undefined);

  readonly summary = computed(() => {
    const file = this.file();
    const realm = this.realm();
    return file && realm ? findCharacterSummary(file, realm, this.urlName()) : undefined;
  });
  readonly character = computed(() => this.summary() ?? { name: this.urlName(), realm: this.realm() ?? '' });
  readonly identity = computed(() => {
    const summary = this.summary();
    return summary && identityLine(summary);
  });
  readonly color = computed(() => getClassColor(this.summary()?.classId ?? 0) ?? '#e0e0e0');
  readonly crest = computed(() => {
    const summary = this.summary();
    return summary && getClassCrestPath(summary.classId);
  });
  readonly raid = computed(() => {
    const file = this.file();
    const summary = this.summary();
    return file && summary && raidCard(file, summary);
  });
  readonly mythicPlus = computed(() => {
    const file = this.file();
    const summary = this.summary();
    return file && summary && mythicPlusCard(file, summary);
  });
  readonly arena = computed(() => {
    const summary = this.summary();
    return summary ? arenaRows(summary) : [];
  });
  readonly links = computed(() => ({
    raids: characterLink(this.character(), 'raids'),
    mythicPlus: characterLink(this.character(), 'mythic-plus'),
    pvp: characterLink(this.character(), 'pvp')
  }));
  private readonly generatedAt = computed(() => {
    const generatedAt = this.file()?.generatedAt;
    return generatedAt ? new Date(generatedAt) : undefined;
  });

  constructor() {
    setPageHeader(() => ({ lastEdited: this.generatedAt() }));
    effect(() => {
      this.urlName();
      this.realm();
      untracked(() => this.loadData());
    });
  }

  loadData(): void {
    const realm = this.realm();
    this.loading?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(undefined);
    if (!realm) {
      this.file.set(undefined);
      this.isLoading.set(false);
      return;
    }

    this.loading = this.dataFiles.getJson<CharacterSummaryFile>(characterSummaryFile(realm, this.urlName()))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: file => {
          this.file.set(file);
          this.isLoading.set(false);
        },
        error: (error: unknown) => {
          this.file.set(undefined);
          if (!(error instanceof HttpErrorResponse && error.status === 404)) {
            console.error('Failed to load the character summary:', error);
            this.loadError.set('The character could not be loaded.');
          }
          this.isLoading.set(false);
        }
      });
  }
}
