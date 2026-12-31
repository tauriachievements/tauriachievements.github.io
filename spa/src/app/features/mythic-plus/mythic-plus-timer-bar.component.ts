import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { UPGRADE_CUTOFFS } from './mythic-plus';
import { RunView } from './mythic-plus-views';

@Component({
  selector: 'app-mythic-plus-timer-bar',
  template: `
    <div class="timer-bar" aria-hidden="true">
      <span class="timer-fill" [class.over]="run().upgrades === 0" [style.width.%]="run().timerPercent"></span>
      @for (mark of cutoffMarks; track mark.upgrades) {
        <span class="timer-mark" [style.left.%]="mark.percent"></span>
      }
    </div>
  `,
  styleUrl: './mythic-plus-timer-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusTimerBarComponent {
  readonly run = input.required<Pick<RunView, 'upgrades' | 'timerPercent'>>();

  readonly cutoffMarks = UPGRADE_CUTOFFS.filter(cutoff => cutoff.percent < 100);
}
