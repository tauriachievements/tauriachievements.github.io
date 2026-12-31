import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Role } from '../../game/wow';

const ROLE_ICON_PATHS: Readonly<Record<Role, string>> = {
  tank: 'M12 2 4 5v6.1c0 5 3.4 9.6 8 10.9 4.6-1.3 8-5.9 8-10.9V5l-8-3z',
  healer: 'M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z',
  dps: 'M21 3l-7.5 1.6-7.8 7.8-1.9-1.9-1.4 1.4 2.6 2.6-2.4 2.4a1.5 1.5 0 1 0 2.1 2.1l2.4-2.4 2.6 2.6 1.4-1.4-1.9-1.9 7.8-7.8z'
};

@Component({
  selector: 'app-mythic-plus-role-icon',
  template: '<svg viewBox="0 0 24 24" focusable="false"><path [attr.d]="path()" /></svg>',
  styleUrl: './mythic-plus-role-icon.component.scss',
  host: { 'aria-hidden': 'true', '[class]': 'role()' },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusRoleIconComponent {
  readonly role = input.required<Role>();

  readonly path = computed(() => ROLE_ICON_PATHS[this.role()]);
}
