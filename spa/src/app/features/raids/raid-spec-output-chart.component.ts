import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconTipsComponent } from '../../shared/icon-tips.component';
import { RevealDirective } from '../../shared/motion/reveal.directive';
import { SpecOutputChart } from './raid-spec-output';

@Component({
  selector: 'app-raid-spec-output-chart',
  imports: [IconTipsComponent, RouterLink, DecimalPipe, RevealDirective],
  templateUrl: './raid-spec-output-chart.component.html',
  styleUrl: './raid-spec-output-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class RaidSpecOutputChartComponent {
  readonly chart = input.required<SpecOutputChart>();
  readonly scope = input.required<string>();
}
