import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { GuildBadge } from './guild-badge';

const NUTS = [
  { side: 'left', className: 'nut nut-left', cord: 'M9 8.6V13.2', at: 'translate(9 19.9)' },
  { side: 'right', className: 'nut nut-right', cord: 'M23 8.6V12.6', at: 'translate(23 19.3)' }
] as const;

const SKULL = 'M18 1C27.4 1 34.5 7 34.5 15.2C34.5 18.8 33.6 21.4 32 23.2L29.6 24.6C28.4 25.2 27.6 25.8 26.4 26.4L25.6 37.6'
  + 'Q25.6 39.3 24.33 39.3Q23.07 39.3 23.07 37.6Q23.07 39.3 21.8 39.3Q20.53 39.3 20.53 37.6Q20.53 39.3 19.27 39.3Q18 39.3 18 37.6'
  + 'Q18 39.3 16.73 39.3Q15.47 39.3 15.47 37.6Q15.47 39.3 14.2 39.3Q12.93 39.3 12.93 37.6Q12.93 39.3 11.67 39.3Q10.4 39.3 10.4 37.6'
  + 'L9.6 26.4C8.4 25.8 7.6 25.2 6.4 24.6L4 23.2C2.4 21.4 1.5 18.8 1.5 15.2C1.5 7 8.6 1 18 1Z';

@Component({
  selector: 'app-guild-badge',
  host: {
    class: 'guild-badge',
    '[class.heading]': "size() === 'heading'",
    '[class.skull-badge]': "badge() === 'skull'"
  },
  templateUrl: './guild-badge.component.html',
  styleUrl: './guild-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GuildBadgeComponent {
  readonly badge = input.required<GuildBadge>();
  readonly size = input<'row' | 'heading'>('row');
  readonly nuts = NUTS;
  readonly skull = SKULL;
}
