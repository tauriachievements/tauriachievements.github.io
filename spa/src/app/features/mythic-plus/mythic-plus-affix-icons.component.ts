import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MythicPlusAffix } from './mythic-plus';

@Component({
  selector: 'app-mythic-plus-affix-icons',
  template: `
    @for (affix of affixes(); track affix.id) {
      <span class="affix">
        <span class="affix-icon"><img [src]="affix.icon" [alt]="affix.name" loading="lazy" /></span>
        <span class="affix-tooltip" aria-hidden="true">{{ affix.name }}</span>
      </span>
    }
  `,
  styleUrl: './mythic-plus-affix-icons.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusAffixIconsComponent {
  readonly affixes = input.required<readonly MythicPlusAffix[]>();
}
