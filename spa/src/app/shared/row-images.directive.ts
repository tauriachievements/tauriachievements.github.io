import { DestroyRef, Directive, ElementRef, InjectionToken, inject, input } from '@angular/core';
import { LOADED_IMAGE_ATTRIBUTE } from '../core/image-placeholders';
import { RowImageState, nextRowImages } from './row-images';

const HELD_IMAGE_ATTRIBUTE = 'data-held';
const DOWNLOADS_AT_ONCE = 6;
const LONGEST_DOWNLOAD_MS = 10_000;
const REACH = '0px 0px 600px 0px';

const SHOWN_IMAGES = new InjectionToken<Set<string>>('SHOWN_IMAGES', { providedIn: 'root', factory: () => new Set() });

@Directive({
  selector: '[appRowImages]'
})
export class RowImagesDirective {
  readonly appRowImages = input.required<string>();

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly shownImages = inject(SHOWN_IMAGES);
  private readonly framesInReach = new Set<Element>();
  private readonly overdue = new WeakSet<HTMLImageElement>();
  private readonly timers = new Map<HTMLImageElement, ReturnType<typeof setTimeout>>();
  private frameObserver?: IntersectionObserver;
  private heldRows: HTMLImageElement[][] = [];

  constructor() {
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const frameObserver = new IntersectionObserver(entries => this.updateReach(entries), { rootMargin: REACH });
    const imageObserver = new MutationObserver(changes => this.update(changes));
    this.frameObserver = frameObserver;
    imageObserver.observe(this.host, { childList: true, subtree: true, attributes: true, attributeFilter: [LOADED_IMAGE_ATTRIBUTE] });

    inject(DestroyRef).onDestroy(() => {
      frameObserver.disconnect();
      imageObserver.disconnect();
      this.timers.forEach(timer => clearTimeout(timer));
    });
  }

  private updateReach(entries: IntersectionObserverEntry[]): void {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) {
        this.framesInReach.add(target);
      } else {
        this.framesInReach.delete(target);
      }
    }
    this.advance();
  }

  private update(changes: MutationRecord[]): void {
    if (changes.some(change => change.type === 'childList' || !this.isLoaded(change.target as Element))) {
      this.holdRows();
    }
    this.advance();
  }

  private holdRows(): void {
    const rows = Array.from(this.host.children, row => Array.from(row.querySelectorAll<HTMLImageElement>(this.appRowImages())));
    rows.filter(images => images.some(image => this.needsHold(image))).forEach(images => this.hold(images));
    this.heldRows = this.stillHeld(rows);
  }

  private advance(): void {
    if (this.heldRows.length === 0) {
      return;
    }

    const inReach = this.heldRows.map(images => images.filter(image => this.isHeld(image) && this.isInReach(image)));
    inReach.flat()
      .filter(image => this.stateOf(image) === 'waiting' && this.wasShown(image))
      .forEach(image => this.start(image));

    const { start, show } = nextRowImages(inReach, image => this.stateOf(image), DOWNLOADS_AT_ONCE);
    start.forEach(image => this.start(image));
    show.forEach(image => this.show(image));
    this.heldRows
      .filter(images => images.every(image => !this.isInReach(image) && this.stateOf(image) === 'settled'))
      .forEach(images => images.forEach(image => this.show(image)));
    this.heldRows = this.stillHeld(this.heldRows);
  }

  private stillHeld(rows: HTMLImageElement[][]): HTMLImageElement[][] {
    return rows.filter(images => images.some(image => this.isHeld(image)));
  }

  private frameOf(image: HTMLImageElement): Element {
    return image.parentElement ?? image;
  }

  private isInReach(image: HTMLImageElement): boolean {
    return this.framesInReach.has(this.frameOf(image));
  }

  private isLoaded(image: Element): boolean {
    return image.hasAttribute(LOADED_IMAGE_ATTRIBUTE);
  }

  private isHeld(image: HTMLImageElement): boolean {
    return image.hasAttribute(HELD_IMAGE_ATTRIBUTE);
  }

  private wasShown(image: HTMLImageElement): boolean {
    return this.shownImages.has(image.src);
  }

  private needsHold(image: HTMLImageElement): boolean {
    return !this.isHeld(image) && !this.wasShown(image) && this.stateOf(image) !== 'settled';
  }

  private stateOf(image: HTMLImageElement): RowImageState {
    if (this.isLoaded(image) || this.overdue.has(image)) {
      return 'settled';
    }
    return image.getAttribute(HELD_IMAGE_ATTRIBUTE) === 'loading' ? 'loading' : 'waiting';
  }

  private hold(images: HTMLImageElement[]): void {
    for (const image of images.filter(candidate => !this.isHeld(candidate))) {
      this.frameObserver?.observe(this.frameOf(image));
      image.setAttribute(HELD_IMAGE_ATTRIBUTE, this.stateOf(image) === 'settled' ? 'loading' : 'waiting');
    }
  }

  private start(image: HTMLImageElement): void {
    image.setAttribute(HELD_IMAGE_ATTRIBUTE, 'loading');
    image.loading = 'eager';
    this.timers.set(image, setTimeout(() => {
      this.overdue.add(image);
      this.advance();
    }, LONGEST_DOWNLOAD_MS));
  }

  private show(image: HTMLImageElement): void {
    if (this.isLoaded(image)) {
      this.shownImages.add(image.src);
    }
    this.frameObserver?.unobserve(this.frameOf(image));
    this.framesInReach.delete(this.frameOf(image));
    image.removeAttribute(HELD_IMAGE_ATTRIBUTE);
    image.loading = 'lazy';
    clearTimeout(this.timers.get(image));
    this.timers.delete(image);
  }
}
