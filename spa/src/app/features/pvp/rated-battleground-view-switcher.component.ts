import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export type RatedBattlegroundContentView = 'players' | 'matches';

@Component({
  selector: 'app-rated-battleground-view-switcher',
  templateUrl: './rated-battleground-view-switcher.component.html',
  styleUrls: ['./rated-battleground-view-switcher.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RatedBattlegroundViewSwitcherComponent {
  readonly selectedView = input.required<RatedBattlegroundContentView>();
  readonly viewChange = output<RatedBattlegroundContentView>();
}
