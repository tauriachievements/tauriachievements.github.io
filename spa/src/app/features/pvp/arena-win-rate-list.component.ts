import { DecimalPipe, PercentPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { WinRateRow } from './arena-character-views';

@Component({
  selector: 'app-arena-win-rate-list',
  templateUrl: './arena-win-rate-list.component.html',
  styleUrls: ['./arena-win-rate-list.component.scss'],
  imports: [DecimalPipe, PercentPipe],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ArenaWinRateListComponent {
  readonly rows = input.required<readonly WinRateRow[]>();
  readonly label = input.required<string>();
}
