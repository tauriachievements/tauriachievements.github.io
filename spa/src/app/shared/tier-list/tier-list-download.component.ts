import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { RoleTierList } from './tier-list';
import { TierListImageInfo, renderTierListImage, saveImage, tierListImageName } from './tier-list-image';

@Component({
  selector: 'app-tier-list-download',
  template: `
    <button type="button" class="download-button" [disabled]="disabled() || !info() || saving()" (click)="download()">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8m-3.5-3.5L8 10l3.5-3.5M2.5 11.5V14h11v-2.5" /></svg>
      <span>{{ saving() ? 'Saving…' : 'Download Tier List Image' }}</span>
    </button>
    @if (failed()) {
      <p class="save-error" role="alert">The image could not be made.</p>
    }
  `,
  styleUrl: './tier-list-download.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TierListDownloadComponent {
  private readonly document = inject(DOCUMENT);

  readonly lists = input.required<readonly RoleTierList[]>();
  readonly info = input<TierListImageInfo>();
  readonly disabled = input(false);

  readonly saving = signal(false);
  readonly failed = signal(false);

  async download(): Promise<void> {
    const info = this.info();
    if (!info || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.failed.set(false);
    const date = new Date();
    try {
      saveImage(this.document, await renderTierListImage(this.document, this.lists(), info, date), tierListImageName(info, date));
    } catch (error) {
      console.error('Failed to save the tier list image:', error);
      this.failed.set(true);
    } finally {
      this.saving.set(false);
    }
  }
}
