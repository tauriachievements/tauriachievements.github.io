import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DateLabelPipe } from '../../shared/date-label.pipe';
import { upgradeStars } from './mythic-plus';
import { MythicPlusAffixIconsComponent } from './mythic-plus-affix-icons.component';
import { MythicPlusMemberLinksComponent } from './mythic-plus-member-links.component';
import { MythicPlusRoleIconComponent } from './mythic-plus-role-icon.component';
import { injectRunAge } from './mythic-plus-run-age';
import { MythicPlusRunDetailsComponent } from './mythic-plus-run-details.component';
import { VIDEO_ICON_PATH } from './mythic-plus-videos';
import { RunRow, RunSort, RunSortKey, rankWidth, runAriaSort, runSortLabel } from './mythic-plus-views';

@Component({
  selector: 'app-mythic-plus-runs-list',
  imports: [
    MythicPlusAffixIconsComponent,
    MythicPlusMemberLinksComponent,
    MythicPlusRoleIconComponent,
    MythicPlusRunDetailsComponent,
    DateLabelPipe,
    DecimalPipe,
    NgTemplateOutlet
  ],
  templateUrl: './mythic-plus-runs-list.component.html',
  styleUrl: './mythic-plus-runs-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusRunsListComponent {
  readonly rows = input.required<readonly RunRow[]>();
  readonly expandedRunId = input<string | undefined>();
  readonly emptyMessage = input('');
  readonly cards = input(false);
  readonly caption = input('Mythic+ runs ranked by score');

  readonly completed = input(false);
  readonly sort = input<RunSort>();
  readonly sortKeys = input<readonly RunSortKey[]>([]);
  readonly reversible = input(false);
  readonly sortChange = output<RunSortKey>();

  readonly toggleRun = output<string>();

  readonly rankWidth = computed(() => rankWidth(this.rows()));

  readonly completedAgo = injectRunAge();

  readonly upgradeStars = upgradeStars;
  readonly videoIconPath = VIDEO_ICON_PATH;

  ariaSort(key: RunSortKey): string | null {
    const sort = this.sort();
    return sort?.key === key ? runAriaSort(sort) : null;
  }

  sortArrow(key: RunSortKey): string {
    const sort = this.sort();
    return sort?.key === key ? (sort.reversed ? ' ▲' : ' ▼') : '';
  }

  sortHint(key: RunSortKey): string {
    const sort = this.sort();
    if (sort?.key !== key) {
      return `Click for ${runSortLabel({ key, reversed: false }).toLowerCase()}.`;
    }

    const current = `${runSortLabel(sort)}.`;
    return this.reversible()
      ? `${current} Click for ${runSortLabel({ key, reversed: !sort.reversed }).toLowerCase()}.`
      : current;
  }

  isExpanded(runId: string): boolean {
    return this.expandedRunId() === runId;
  }
}
