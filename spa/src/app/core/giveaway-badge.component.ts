import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DISCORD_INVITE_URL } from './nav-sections';

@Component({
  selector: 'app-giveaway-badge',
  templateUrl: './giveaway-badge.component.html',
  styleUrls: ['./giveaway-badge.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GiveawayBadgeComponent {
  protected readonly discordUrl = DISCORD_INVITE_URL;
}
