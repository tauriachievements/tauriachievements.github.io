import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MythicPlusDungeon, WEEK_LABELS, WEEK_TYPES, upgradeStars } from './mythic-plus';
import { GuildOrder } from './mythic-plus-guild';
import { BestRunCell, GuildRow, TopKeyCell, bestRunTitle, weekKey } from './mythic-plus-views';
import { GuildBadgeComponent } from '../../shared/guild-badge.component';
import { guildBadge } from '../../shared/guild-badge';

const CAPTIONS: Readonly<Record<GuildOrder, string>> = {
  score: 'Guilds ranked by the score of their guild runs: half of their best Fortified and half of their best Tyrannical key in each dungeon',
  key: 'Guilds ranked by the highest key they timed as a guild',
  runs: 'Guilds ranked by the number of guild runs'
};

@Component({
  selector: 'app-mythic-plus-guilds-list',
  imports: [RouterLink, DecimalPipe, GuildBadgeComponent],
  templateUrl: './mythic-plus-guilds-list.component.html',
  styleUrl: './mythic-plus-guilds-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusGuildsListComponent {
  private readonly router = inject(Router);

  readonly rows = input.required<readonly GuildRow[]>();
  readonly dungeons = input.required<readonly MythicPlusDungeon[]>();
  readonly singleDungeon = input(false);
  readonly order = input<GuildOrder>('score');
  readonly emptyMessage = input('');
  readonly cards = input(false);
  readonly guildBadge = guildBadge;

  readonly caption = computed(() => CAPTIONS[this.order()]);
  readonly upgradeStars = upgradeStars;
  readonly bestTitle = bestRunTitle;
  readonly weekTypes = WEEK_TYPES;
  readonly weekLabels = WEEK_LABELS;
  readonly weekKey = weekKey;

  openGuild(row: GuildRow): void {
    if (row.link) {
      this.router.navigate(row.link);
    }
  }

  topKeyTitle(top: TopKeyCell): string {
    return `Highest key timed as a guild: ${top.dungeon.name} +${top.keyLevel} in ${top.clearTime}`;
  }

  runsTitle(row: GuildRow): string {
    return `${row.timedRuns.toLocaleString('en-US')} of ${row.runs.toLocaleString('en-US')} guild ${row.runs === 1 ? 'run' : 'runs'} in time`;
  }

  playedBests(row: GuildRow): BestRunCell[] {
    return row.bests.filter((best): best is BestRunCell => best !== undefined);
  }
}
