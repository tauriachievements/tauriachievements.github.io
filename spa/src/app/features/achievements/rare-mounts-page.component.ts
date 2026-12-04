import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataFileService } from '../../core/data-file.service';
import { getLocalTimeZoneLabel } from '../../core/time-zone-label';
import { getArmoryUrl } from '../../game/armory';
import { getClassColor } from '../../game/class-colors';
import { prefersReducedMotion } from '../../shared/motion/motion';
import { SkeletonComponent } from '../../shared/skeleton.component';
import { RareMountGroup, RareMountOwner, RareMountsFile, RareMountsView, isNotScannedYet, rareMountsView } from './rare-mounts';

@Component({
  selector: 'app-rare-mounts-page',
  templateUrl: './rare-mounts-page.component.html',
  styleUrls: ['./rare-items-page.component.scss', './rare-mounts-page.component.scss'],
  imports: [DatePipe, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RareMountsPageComponent implements OnInit {
  private readonly dataFiles = inject(DataFileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  readonly view = signal<RareMountsView | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly notScanned = signal(false);
  readonly loadError = signal<string | undefined>(undefined);
  readonly timeZoneLabel = computed(() => getLocalTimeZoneLabel(this.view()?.scannedAt));

  ngOnInit(): void {
    this.loadData();
  }

  retryLoad(): void {
    this.loadData();
  }

  showMount(group: RareMountGroup): void {
    this.host.querySelector(`#${group.anchor}`)?.scrollIntoView?.({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start'
    });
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
