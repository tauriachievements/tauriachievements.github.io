import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { MythicPlusDungeon, WeekType, upgradeStars } from './mythic-plus';
import { DungeonRank } from './mythic-plus-profile';
import { RunView } from './mythic-plus-views';

export interface DungeonWeekBest {
  week: WeekType;
  label: string;
  run?: RunView;
  points: number;
  rank?: DungeonRank;
  rankLabel: string;
}

export interface DungeonBest {
  dungeon: MythicPlusDungeon;
  points: number;
  color: string;
  played: boolean;
  weeks: DungeonWeekBest[];
}

export const DUNGEON_BESTS_CARDS_QUERY = '(max-width: 1023px)';

export interface WeekColumn {
  week: WeekType;
  label: string;
  icon?: string;
}

@Component({
  selector: 'app-mythic-plus-dungeon-bests',
  imports: [DateLabelPipe, DecimalPipe, NgTemplateOutlet],
  templateUrl: './mythic-plus-dungeon-bests.component.html',
  styleUrl: './mythic-plus-dungeon-bests.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusDungeonBestsComponent {
  readonly bests = input.required<readonly DungeonBest[]>();
  readonly columns = input.required<readonly WeekColumn[]>();
  readonly cards = input(false);
  readonly notPlayedLabel = input.required<string>();

  readonly upgradeStars = upgradeStars;
}
