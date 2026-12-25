import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MythicPlusDungeon, WEEK_LABELS, WEEK_TYPES, upgradeStars } from './mythic-plus';
import { scoreChangeLabel } from './mythic-plus-profile';
import { BestRunCell, PlayerRow, bestRunTitle, raisedScoreLabel, weekKey } from './mythic-plus-views';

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
  readonly scoreChangeLabel = scoreChangeLabel;
  readonly weekTypes = WEEK_TYPES;
  readonly weekLabels = WEEK_LABELS;
  readonly weekKey = weekKey;

  rankChangeLabel(change: number): string {
    return change > 0
      ? `Climbed ${change.toLocaleString('en-US')} ${change === 1 ? 'rank' : 'ranks'} since the last scan`
      : change < 0
        ? `Fell ${Math.abs(change).toLocaleString('en-US')} ${change === -1 ? 'rank' : 'ranks'} since the last scan`
        : 'Rank unchanged since the last scan';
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

  playedBests(row: PlayerRow): BestRunCell[] {
    return row.bests.filter((best): best is BestRunCell => best !== undefined);
  }
}
