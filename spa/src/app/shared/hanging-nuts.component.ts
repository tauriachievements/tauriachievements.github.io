import { ChangeDetectionStrategy, Component, input } from '@angular/core';

const NUTS = [
  { side: 'left', className: 'nut nut-left', cord: 'M9 8.6V13.2', at: 'translate(9 19.9)' },
  { side: 'right', className: 'nut nut-right', cord: 'M23 8.6V12.6', at: 'translate(23 19.3)' }
] as const;

@Component({
  selector: 'app-hanging-nuts',
  host: { class: 'hanging-nuts', '[class.heading]': "size() === 'heading'" },
  template: `
    <svg viewBox="0 0 32 28" aria-hidden="true" focusable="false">
      @for (nut of nuts; track nut.side) {
        <g [attr.class]="nut.className">
          <path class="cord" [attr.d]="nut.cord" />
          <g [attr.transform]="nut.at">
            <circle class="shell" r="7" />
            <path class="shade" d="M6.06 -3.5A7 7 0 0 1 -3.5 6.06A8.4 8.4 0 0 0 6.06 -3.5Z" />
            <path class="ridge" d="M-5.6 -2.6c.8-1.2 1.6.4 2.4-.8s1.4-1.6 2-.4M-6.2 .9c.9-1 1.7.6 2.6-.4s1.4-1 2.2 0M-5.2 4.2c.8-.9 1.6.5 2.4-.4s1.2-.8 1.8.2M-3.8 -5.4c.7-.6 1.3.4 2-.2M1.2 -3.4c.6-1.1 1.4.3 2.2-.7s1.4-1 2.2.3M1.4 -.2c.8-1 1.7.5 2.6-.4s1.4-1 2.2 0M1.2 3.4c.8-.9 1.6.5 2.4-.4s1.2-.8 2 .2M1.6 -5.8c.7-.5 1.3.4 2-.1" />
            <path class="crevice" d="M-5.2 -1.2c.7-.8 1.4.3 2.1-.5M-5.6 2.4c.8-.8 1.5.4 2.3-.3M-4.4 5.6c.6-.6 1.2.3 1.8-.2M1.6 -1.9c.7-.8 1.4.3 2.2-.5M1.8 1.8c.8-.8 1.5.4 2.3-.3M1.8 5c.6-.6 1.2.3 1.9-.2" />
            <path class="seam" d="M0 -7C-.9 -4.5 .9 -2.2 0 0S.9 4.5 0 7" />
            <path class="shine" d="M-4.4 -4.2A5.6 5.6 0 0 1 -1.4 -5.7" />
            <circle class="outline" r="7" />
          </g>
        </g>
      }
      <rect class="tag" x="6" y=".5" width="20" height="8.6" rx="2" />
      <text class="tag-text" x="16" y="7.55" textLength="16.4" lengthAdjust="spacingAndGlyphs">DEEZ</text>
    </svg>
  `,
  styles: [`
    @use './mythic-plus-shared' as *;
    :host { display: inline-flex; width: 32px; height: 28px; flex: none; margin: -4px 0; vertical-align: middle; }
    :host(.heading) { width: 40px; height: 35px; margin: -6px 0; }
    svg { width: 100%; height: 100%; overflow: visible; }
    .cord { fill: none; stroke: #cbb38a; stroke-width: .9; stroke-linecap: round; }
    .shell { fill: #e07b22; }
    .shade { fill: #a9520f; opacity: .55; }
    .ridge { fill: none; stroke: #f8bd6a; stroke-width: .75; stroke-linecap: round; }
    .crevice { fill: none; stroke: #a24e12; stroke-width: .7; stroke-linecap: round; }
    .seam { fill: none; stroke: #7a3a0e; stroke-width: 1; stroke-linecap: round; }
    .shine { fill: none; stroke: #ffe0b0; stroke-width: 1.2; stroke-linecap: round; opacity: .8; }
    .outline { fill: none; stroke: #3b1d09; stroke-width: .9; }
    .tag { fill: #f4efe4; stroke: #2a1a0e; stroke-width: 1; }
    .tag-text { fill: #1b1b1b; font-family: 'Arial Black', Arial, sans-serif; font-size: 7.6px; font-weight: 900; text-anchor: middle; }
    .nut-left { transform-origin: 9px 8.8px; }
    .nut-right { transform-origin: 23px 8.8px; }

    @include motion-safe {
      .nut-left { animation: mp-nut-swing 2.8s infinite; }
      .nut-right { animation: mp-nut-swing 2.8s -.3s infinite; }
      :host(:hover) .nut,
      :host-context(a:hover) .nut,
      :host-context(a:focus-visible) .nut { animation: mp-nut-jiggle 1.3s var(--ease-in-out); }
      :host(:hover) .nut-right,
      :host-context(a:hover) .nut-right,
      :host-context(a:focus-visible) .nut-right { animation-delay: 90ms; }
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HangingNutsComponent {
  readonly size = input<'row' | 'heading'>('row');
  readonly nuts = NUTS;
}
