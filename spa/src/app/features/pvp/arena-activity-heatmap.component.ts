import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ActivityGrid } from './arena-character-stats';
import { WEEKDAY_LABELS } from './arena-character-views';

@Component({
  selector: 'app-arena-activity-heatmap',
  templateUrl: './arena-activity-heatmap.component.html',
  styleUrls: ['./arena-activity-heatmap.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ArenaActivityHeatmapComponent {
  readonly grid = input.required<ActivityGrid>();

  readonly days = WEEKDAY_LABELS;
  readonly hours = Array.from({ length: 24 }, (_, hour) => hour);
  readonly hourMarks = [0, 6, 12, 18];
  readonly rows = computed(() => this.grid().cells.map((cells, day) => ({ day: this.days[day], cells })));

  level(count: number): number {
    const max = this.grid().max;
    return max > 0 && count > 0 ? 0.18 + 0.82 * (count / max) : 0;
  }

  cellLabel(day: string, hour: number, count: number): string {
    return `${day} ${String(hour).padStart(2, '0')}:00 · ${count} ${count === 1 ? 'game' : 'games'}`;
  }
}
