import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MythicPlusDungeon, WEEK_LABELS, WEEK_TYPES, WeekType, upgradeStars } from './mythic-plus';
import { BestRunCell, PlayerRow, WeekKey, bestRunTitle, raisedScoreLabel } from './mythic-plus-views';

const WEEK_SHORT_LABELS: Readonly<Record<WeekType, string>> = { fortified: 'Fort', tyrannical: 'Tyr' };

@Component({
  selector: 'app-mythic-plus-players-list',
  imports: [RouterLink, DecimalPipe],
  templateUrl: './mythic-plus-players-list.component.html',
  styleUrl: './mythic-plus-players-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusPlayersListComponent {
  private readonly router = inject(Router);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  readonly rows = input.required<readonly PlayerRow[]>();
  readonly dungeons = input.required<readonly MythicPlusDungeon[]>();
  readonly singleDungeon = input(false);
  readonly emptyMessage = input('');
  readonly cards = input(false);
  readonly highlightKey = input<string | undefined>();
  readonly ladder = input<'server' | 'guild'>('server');

  readonly upgradeStars = upgradeStars;
  readonly bestTitle = bestRunTitle;
  readonly raisedLabel = raisedScoreLabel;
  readonly weekTypes = WEEK_TYPES;
  readonly weekLabels = WEEK_LABELS;
  readonly weekShortLabels = WEEK_SHORT_LABELS;

  rankChangeLabel(change: number): string {
    return change > 0
      ? `Climbed ${change} ${change === 1 ? 'rank' : 'ranks'} since the last scan`
      : change < 0
        ? `Fell ${Math.abs(change)} ${change === -1 ? 'rank' : 'ranks'} since the last scan`
        : 'Rank unchanged since the last scan';
  }

  scoreChangeLabel(change: number): string {
    return change > 0
      ? `+${change.toFixed(1)} score since the last scan`
      : change < 0
        ? `−${Math.abs(change).toFixed(1)} score since the last scan`
        : '0.0 score since the last scan';
  }

  private scrolledTo?: string;

  constructor() {
    afterRenderEffect(() => {
      const key = this.highlightKey();
      if (!key || key === this.scrolledTo || !this.rows().some(row => row.key === key)) {
        return;
      }

      this.scrolledTo = key;
      this.host.querySelector('.highlighted')?.scrollIntoView?.({ block: 'center' });
    });
  }

  openProfile(row: PlayerRow): void {
    this.router.navigate(row.member.profileLink);
  }

  weekKey(best: BestRunCell | undefined, week: WeekType): WeekKey | undefined {
    return best?.weeks.find(key => key.week === week);
  }

  playedBests(row: PlayerRow): BestRunCell[] {
    return row.bests.filter((best): best is BestRunCell => best !== undefined);
  }
}
