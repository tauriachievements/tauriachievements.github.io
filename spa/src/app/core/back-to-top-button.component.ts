import { ChangeDetectionStrategy, Component, HostListener, signal } from '@angular/core';
import { isChristmasSeason } from './christmas';

@Component({
  selector: 'app-back-to-top-button',
  templateUrl: './back-to-top-button.component.html',
  styleUrls: ['./back-to-top-button.component.scss', './back-to-top-button.christmas.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BackToTopButtonComponent {
  readonly isVisible = signal(false);
  protected readonly christmas = isChristmasSeason(new Date());

  @HostListener('window:scroll')
  onWindowScroll(): void {
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
    this.isVisible.set(scrollTop > 400);
  }

  scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
