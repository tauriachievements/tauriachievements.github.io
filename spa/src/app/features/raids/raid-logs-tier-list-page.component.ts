import { ChangeDetectionStrategy, Component, OnInit, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { scoresBySpecForKills } from './raid-scores';
import { SPEC_TOP_SCORES } from '../../shared/spec-charts/spec-performance';
import { FEW_PLAYERS, TIER_LIST_ROLES, describeTiers } from '../../shared/tier-list/tier-list';
import { SpecTierListComponent } from '../../shared/tier-list/spec-tier-list.component';
import { TierListDownloadComponent } from '../../shared/tier-list/tier-list-download.component';
import { injectDifficultyKills } from './raid-difficulty-kills';
import { raidTierList } from './raid-tier-list';
import { raidImageInfo } from './raid-tier-list-image';
import { RaidDifficultySwitchComponent } from './raid-difficulty-switch.component';
import { LoadStateComponent } from '../../shared/load-state.component';
import { setPageHeader } from '../../core/page-header';

@Component({
  selector: 'app-raid-logs-tier-list-page',
  imports: [RaidDifficultySwitchComponent, SpecTierListComponent, TierListDownloadComponent, LoadStateComponent, RouterLink],
  templateUrl: './raid-logs-tier-list-page.component.html',
  styleUrl: './raid-logs-tier-list-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidLogsTierListPageComponent implements OnInit {
  readonly raid = injectDifficultyKills();

  readonly topScores = SPEC_TOP_SCORES;
  readonly fewPlayers = FEW_PLAYERS;
  readonly tierRule = describeTiers();

  readonly tierLists = computed(() => {
    const scores = scoresBySpecForKills(this.raid.index()?.bosses ?? [], this.raid.kills());
    const difficulty = this.raid.difficulty()?.slug ?? '';
    return TIER_LIST_ROLES.map(({ role, title }) => raidTierList(scores, role, title, difficulty));
  });

  readonly hasLogs = computed(() => this.tierLists().some(list => list.characterCount > 0));

  readonly scope = computed(() => `on ${this.raid.difficulty()?.name ?? ''}`);

  readonly imageInfo = computed(() => {
    const index = this.raid.index();
    const difficulty = this.raid.difficulty();
    return index && difficulty ? raidImageInfo(index.raid, difficulty) : undefined;
  });

  constructor() {
    setPageHeader(() => ({ lastEdited: this.raid.lastEdited() }));
  }

  ngOnInit(): void {
    this.raid.load();
  }
}
