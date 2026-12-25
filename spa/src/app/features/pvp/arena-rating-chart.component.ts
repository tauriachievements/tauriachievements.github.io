import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { signedChange } from '../../shared/scan-change';
import { RatingPoint } from './arena-character-stats';
import { ratingChart } from './arena-character-views';

@Component({
  selector: 'app-arena-rating-chart',
  templateUrl: './arena-rating-chart.component.html',
  styleUrls: ['./arena-rating-chart.component.scss'],
  imports: [DateLabelPipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ArenaRatingChartComponent {
  readonly points = input.required<readonly RatingPoint[]>();

  readonly chart = computed(() => ratingChart(this.points()));
  readonly pointed = signal<number | undefined>(undefined);
  readonly shownIndex = computed(() => this.pointed() ?? this.points().length - 1);
  readonly shown = computed(() => this.points()[this.shownIndex()]);
  readonly first = computed(() => this.points()[0]);
  readonly summary = computed(() => {
    const points = this.points();
    const last = points[points.length - 1];
    return last
      ? `Rating after each of ${points.length} games, from ${points[0].rating.toLocaleString('en-US')} to ${last.rating.toLocaleString('en-US')}, between ${this.chart().low.toLocaleString('en-US')} and ${this.chart().high.toLocaleString('en-US')}.`
      : '';
  });

  readonly signed = signedChange;

  point(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const count = this.points().length;
    if (count === 0 || box.width === 0) {
      return;
    }
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    this.pointed.set(Math.round(share * (count - 1)));
  }

  leave(): void {
    this.pointed.set(undefined);
  }

  date(start: number): Date {
    return new Date(start * 1000);
  }
}
