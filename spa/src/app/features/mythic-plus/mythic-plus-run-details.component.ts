import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { ROLE_LABELS } from './mythic-plus';
import { MythicPlusTimerBarComponent } from './mythic-plus-timer-bar.component';
import { VIDEO_ICON_PATH } from './mythic-plus-videos';
import { RunView } from './mythic-plus-views';

@Component({
  selector: 'app-mythic-plus-run-details',
  imports: [RouterLink, DateLabelPipe, MythicPlusTimerBarComponent],
  templateUrl: './mythic-plus-run-details.component.html',
  styleUrl: './mythic-plus-run-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusRunDetailsComponent {
  readonly run = input.required<RunView>();

  readonly roleLabels = ROLE_LABELS;
  readonly videoIconPath = VIDEO_ICON_PATH;
}
