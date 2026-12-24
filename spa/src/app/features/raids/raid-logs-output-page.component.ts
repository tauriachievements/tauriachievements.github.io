import { ChangeDetectionStrategy, Component, OnInit, computed } from '@angular/core';
import { setPageHeader } from '../../core/page-header';
import { LoadStateComponent } from '../../shared/load-state.component';
import { SPEC_TOP_SCORES } from '../../shared/spec-charts/spec-performance';
import { FEW_PLAYERS } from '../../shared/tier-list/tier-list';
import { injectDifficultyKills } from './raid-difficulty-kills';
import { RaidDifficultySwitchComponent } from './raid-difficulty-switch.component';
import { RaidSpecOutputChartComponent } from './raid-spec-output-chart.component';
import { specOutputCharts } from './raid-spec-output';

@Component({
  selector: 'app-raid-logs-output-page',
  imports: [LoadStateComponent, RaidDifficultySwitchComponent, RaidSpecOutputChartComponent],
  templateUrl: './raid-logs-output-page.component.html',
  styleUrl: './raid-logs-output-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidLogsOutputPageComponent implements OnInit {
  readonly raid = injectDifficultyKills();

  readonly topPlayers = SPEC_TOP_SCORES;
  readonly fewPlayers = FEW_PLAYERS;

  readonly charts = computed(() =>
    specOutputCharts(this.raid.index()?.bosses ?? [], this.raid.kills(), this.raid.difficulty()?.slug ?? ''));

  constructor() {
    setPageHeader(() => ({ lastEdited: this.raid.lastEdited() }));
  }

  ngOnInit(): void {
    this.raid.load();
  }
}
