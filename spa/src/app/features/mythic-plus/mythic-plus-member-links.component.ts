import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MemberView } from './mythic-plus-views';

@Component({
  selector: 'app-mythic-plus-member-links',
  imports: [NgTemplateOutlet, RouterLink],
  templateUrl: './mythic-plus-member-links.component.html',
  styleUrl: './mythic-plus-member-links.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class MythicPlusMemberLinksComponent {
  readonly members = input.required<readonly MemberView[]>();
  readonly stacked = input(false);
}
