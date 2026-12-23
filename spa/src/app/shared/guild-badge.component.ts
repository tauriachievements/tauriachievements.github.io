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

const LION = {
  mane: 'M0 -3.3L1 -2.6L2.2 -3L2.3 -1.8L3.4 -1.2L2.8 -.2L3.5 1L2.5 1.5L2.6 2.7L1.4 2.7L.9 3.8L0 3.2L-.9 3.8L-1.4 2.7'
    + 'L-2.6 2.7L-2.5 1.5L-3.5 1L-2.8 -.2L-3.4 -1.2L-2.3 -1.8L-2.2 -3L-1 -2.6Z',
  face: 'M-1.4 -.5L-.4 0M1.4 -.5L.4 0M-.5 .9L0 1.5L.5 .9M-.8 2.1Q0 2.5 .8 2.1M0 -2.1V-.8'
} as const;

const HOOD = 'M18.8 1.2C24.8 4.2 30.6 9.6 30.6 18.6C30.6 23.8 29.6 27.6 28 31H10C8.4 27.6 7.4 23.8 7.4 18.6C7.4 10 12.4 4.4 18.8 1.2Z';

const OUTLAW_OUTLINE = 'M18.8 1.2C24.8 4.2 30.6 9.6 30.6 18.6C30.6 23.8 29.6 27.6 28 31C32.2 32 34.8 34.4 35.6 39.6H2.4'
  + 'C3.2 34.4 5.8 32 10 31C8.4 27.6 7.4 23.8 7.4 18.6C7.4 10 12.4 4.4 18.8 1.2Z';

@Component({
  selector: 'app-guild-badge',
  host: {
    class: 'guild-badge',
    '[class.heading]': "size() === 'heading'",
    '[class.skull-badge]': "badge() === 'skull'",
    '[class.outlaw-badge]': "badge() === 'outlaw'",
    '[class.endless-badge]': "badge() === 'endless'",
    '[class.miracle-badge]': "badge() === 'miracle'",
    '[class.echoes-badge]': "badge() === 'echoes'"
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
  readonly lion = LION;
  readonly hood = HOOD;
  readonly outlawOutline = OUTLAW_OUTLINE;
}
