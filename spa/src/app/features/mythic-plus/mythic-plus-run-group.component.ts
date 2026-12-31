import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MemberView } from './mythic-plus-views';

@Component({
  selector: 'app-mythic-plus-run-group',
  imports: [RouterLink],
  template: `
    <ul aria-label="Group">
      @for (member of roster(); track member.name + '-' + member.realm) {
        <li>
          <img [src]="member.classIcon" alt="" />
          <a
            [routerLink]="member.profileLink"
            [style.color]="member.color"
            [title]="member.spec + ' ' + member.className"
            [attr.aria-label]="member.name + ', ' + member.spec + ' ' + member.className"
            (click)="$event.stopPropagation()">{{ member.name }}</a>
        </li>
      }
    </ul>
  `,
  styleUrl: './mythic-plus-run-group.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusRunGroupComponent {
  readonly roster = input.required<readonly MemberView[]>();
}
