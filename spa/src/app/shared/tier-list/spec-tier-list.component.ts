import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconTipsComponent } from '../icon-tips.component';
import { RoleTierList } from './tier-list';

@Component({
  selector: 'app-spec-tier-list',
  imports: [IconTipsComponent, RouterLink, DecimalPipe],
  templateUrl: './spec-tier-list.component.html',
  styleUrl: './spec-tier-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SpecTierListComponent {
  readonly lists = input.required<readonly RoleTierList[]>();
  readonly link = input.required<string>();
  readonly scope = input.required<string>();
}
