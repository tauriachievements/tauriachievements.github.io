import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SNOWFLAKE_COUNT, snowflakes } from './christmas';

@Component({
  selector: 'app-snowfall',
  template: `
    @for (flake of flakes; track $index) {
      <span
        class="snowflake"
        [style.left.%]="flake.left"
        [style.opacity]="flake.opacity"
        [style.--size]="flake.size + 'px'"
        [style.--fall]="flake.fall + 's'"
        [style.--sway]="flake.sway + 's'"
        [style.--drift]="flake.drift + 'px'"
        [style.--delay]="flake.delay + 's'"></span>
    }
  `,
  styleUrls: ['./snowfall.component.scss'],
  host: { 'aria-hidden': 'true' },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SnowfallComponent {
  protected readonly flakes = snowflakes(SNOWFLAKE_COUNT);
}
