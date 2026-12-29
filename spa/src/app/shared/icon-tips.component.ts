import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, NgZone, afterNextRender, inject, input, viewChild } from '@angular/core';
import { tipPosition } from './icon-tips';

export interface IconTipText {
  details: string;
  stats?: string;
  secondaryStats?: string;
  description: string;
}

@Component({
  selector: 'app-icon-tips',
  template: `<ng-content /><span #tip class="icon-tip" [class.instant]="instant()" aria-hidden="true"><b #name></b><span #note class="icon-tip-note"></span><span #details class="icon-tip-details"></span><span #stats class="icon-tip-stats"></span><span #secondary class="icon-tip-secondary"></span><span #description class="icon-tip-description"></span></span>`,
  styleUrl: './icon-tips.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IconTipsComponent {
  readonly spells = input<ReadonlyMap<number, IconTipText>>(new Map());
  readonly items = input<ReadonlyMap<number, IconTipText>>(new Map());
  readonly instant = input(false);

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly tip = viewChild.required<ElementRef<HTMLElement>>('tip');
  private readonly name = viewChild.required<ElementRef<HTMLElement>>('name');
  private readonly note = viewChild.required<ElementRef<HTMLElement>>('note');
  private readonly details = viewChild.required<ElementRef<HTMLElement>>('details');
  private readonly stats = viewChild.required<ElementRef<HTMLElement>>('stats');
  private readonly secondary = viewChild.required<ElementRef<HTMLElement>>('secondary');
  private readonly description = viewChild.required<ElementRef<HTMLElement>>('description');
  private anchor?: HTMLElement;
  private shownByFocus = false;
  private followFrame = 0;

  private readonly hide = () => {
    if (!this.anchor) {
      return;
    }
    this.anchor = undefined;
    this.tip().nativeElement.classList.remove('shown');
    const view = this.document.defaultView;
    view?.cancelAnimationFrame(this.followFrame);
    view?.removeEventListener('scroll', this.onScroll, true);
    view?.removeEventListener('resize', this.hide);
    this.document.removeEventListener('keydown', this.onKeyDown);
  };

  private readonly onScroll = () => {
    if (!this.shownByFocus) {
      this.hide();
      return;
    }

    const view = this.document.defaultView;
    view?.cancelAnimationFrame(this.followFrame);
    this.followFrame = view?.requestAnimationFrame(() => {
      if (this.anchor) {
        this.place(this.tip().nativeElement, this.anchor);
      }
    }) ?? 0;
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      this.hide();
    }
  };

  constructor() {
    const zone = inject(NgZone);
    const listeners: Array<[string, EventListener]> = [
      ['pointerover', event => {
        if ((event as PointerEvent).pointerType === 'mouse') {
          this.showFor(event.target, false);
        }
      }],
      ['pointerleave', this.hide],
      ['focusin', event => this.showFor(event.target, true)],
      ['focusout', this.hide]
    ];

    afterNextRender(() => zone.runOutsideAngular(() => {
      for (const [type, listener] of listeners) {
        this.host.addEventListener(type, listener);
      }
    }));

    inject(DestroyRef).onDestroy(() => {
      this.hide();
      for (const [type, listener] of listeners) {
        this.host.removeEventListener(type, listener);
      }
    });
  }

  private showFor(target: EventTarget | null, byFocus: boolean): void {
    const anchor = target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;
    if (!anchor || !this.host.contains(anchor) || (byFocus && !anchor.matches(':focus-visible'))) {
      this.hide();
      return;
    }
    if (anchor === this.anchor) {
      return;
    }

    const tip = this.tip().nativeElement;
    const text = this.spells().get(Number(anchor.dataset['tipSpell'])) ?? this.items().get(Number(anchor.dataset['tipItem']));
    this.name().nativeElement.textContent = anchor.dataset['tip'] ?? '';
    this.name().nativeElement.style.color = anchor.dataset['tipColor'] ?? '';
    this.note().nativeElement.textContent = anchor.dataset['tipNote'] ?? '';
    this.details().nativeElement.textContent = text?.details ?? '';
    this.stats().nativeElement.textContent = text?.stats ?? '';
    this.secondary().nativeElement.textContent = text?.secondaryStats ?? '';
    this.description().nativeElement.textContent = text?.description ?? '';
    this.place(tip, anchor);
    tip.classList.add('shown');

    if (!this.anchor) {
      const view = this.document.defaultView;
      view?.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
      view?.addEventListener('resize', this.hide, { passive: true });
      this.document.addEventListener('keydown', this.onKeyDown);
    }
    this.anchor = anchor;
    this.shownByFocus = byFocus;
  }

  private place(tip: HTMLElement, anchor: HTMLElement): void {
    const viewport = {
      width: this.document.documentElement.clientWidth,
      height: this.document.defaultView?.innerHeight ?? 0
    };
    const { left, top } = tipPosition(tip.getBoundingClientRect(), anchor.getBoundingClientRect(), viewport, 'tipBeside' in anchor.dataset);
    tip.style.top = `${top}px`;
    tip.style.left = `${left}px`;
  }
}
