import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NamedKillWeek } from './raid-kill-weeks';
import { formatFightTime } from './raid-display';
import { raidLogLink } from '../../core/page-links';
import { DateLabelPipe } from '../../shared/date-label.pipe';

@Component({
  selector: 'app-raid-kill-week',
  imports: [RouterLink, DateLabelPipe],
  templateUrl: './raid-kill-week.component.html',
  styleUrl: './raid-kill-week.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidKillWeekComponent {
  readonly week = input.required<NamedKillWeek<unknown>>();
  readonly bossCount = input.required<number>();

  readonly headingId = computed(() => `kill-week-${this.week().start}`);

  readonly logLink = raidLogLink;
  readonly formatFightTime = formatFightTime;
}
