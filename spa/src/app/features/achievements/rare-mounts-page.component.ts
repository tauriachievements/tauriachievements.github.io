import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataFileService } from '../../core/data-file.service';
import { getLocalTimeZoneLabel } from '../../core/time-zone-label';
import { getArmoryUrl } from '../../game/armory';
import { getClassColor } from '../../game/class-colors';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { PagerComponent } from '../../shared/pager.component';
import { pageCount, pageSlice } from '../../shared/pager';
import { SkeletonComponent } from '../../shared/skeleton.component';
import { RareMountGroup, RareMountOwner, RareMountsFile, RareMountsView, isNotScannedYet, rareMountsView } from './rare-mounts';

const OWNERS_PAGE_SIZE = 50;

@Component({
  selector: 'app-rare-mounts-page',
  templateUrl: './rare-mounts-page.component.html',
  styleUrls: ['./rare-items-page.component.scss', './rare-mounts-page.component.scss'],
  imports: [DecimalPipe, DateLabelPipe, PagerComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RareMountsPageComponent implements OnInit {
  private readonly dataFiles = inject(DataFileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly view = signal<RareMountsView | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly notScanned = signal(false);
  readonly loadError = signal<string | undefined>(undefined);
  readonly timeZoneLabel = computed(() => getLocalTimeZoneLabel(this.view()?.scannedAt));

  readonly openMountId = signal<number | undefined>(undefined);
  readonly ownerPage = signal(1);
  private readonly openOwners = computed(() => this.view()?.groups.find(group => group.id === this.openMountId())?.owners ?? []);
  readonly ownerPages = computed(() => pageCount(this.openOwners().length, OWNERS_PAGE_SIZE));
  readonly ownerRows = computed(() => pageSlice(this.openOwners(), this.ownerPage(), OWNERS_PAGE_SIZE));

  ngOnInit(): void {
    this.loadData();
  }

  retryLoad(): void {
    this.loadData();
  }

  isOpen(group: RareMountGroup): boolean {
    return this.openMountId() === group.id;
  }

  toggleMount(group: RareMountGroup, row: HTMLElement): void {
    const top = row.getBoundingClientRect().top;
    this.openMountId.set(this.isOpen(group) ? undefined : group.id);
    this.ownerPage.set(1);
    afterNextRender(() => {
      const shift = row.getBoundingClientRect().top - top;
      if (shift) {
        window.scrollBy(0, shift);
      }
    }, { injector: this.injector });
  }

  goToOwnerPage(page: number): void {
    this.ownerPage.set(page);
  }

  armoryUrl(row: RareMountOwner): string {
    return getArmoryUrl(row.character.name, row.character.realm);
  }

  classColor(row: RareMountOwner): string {
    return getClassColor(row.character.class) ?? '#b7df86';
  }

  private loadData(): void {
    this.isLoading.set(true);
    this.notScanned.set(false);
    this.loadError.set(undefined);

    this.dataFiles.getJson<RareMountsFile>('RareMounts.json')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: file => {
          try {
            this.view.set(rareMountsView(file));
          } catch (error) {
            this.fail(error);
            return;
          }
          this.isLoading.set(false);
        },
        error: error => this.fail(error)
      });
  }

  private fail(error: unknown): void {
    this.isLoading.set(false);
    if (isNotScannedYet(error)) {
      this.notScanned.set(true);
      return;
    }

    console.error('Failed to load rare mounts:', error);
    this.loadError.set('The rare mounts could not be loaded. Please try again.');
  }
}
