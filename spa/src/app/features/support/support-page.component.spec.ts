import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { CURRENCY_ICON_PATHS, DONATIONS, TESTIMONIALS } from './support';
import { SupportPageComponent } from './support-page.component';

const EMOJI = /\p{Emoji_Presentation}/u;

async function render(): Promise<HTMLElement> {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(SupportPageComponent);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('SupportPageComponent', () => {
  it('draws the currency of every donation as an SVG icon', async () => {
    const element = await render();
    const drawn = [...element.querySelectorAll('.supporter')].map(row =>
      row.querySelector('svg.supporter-icon path')?.getAttribute('d')
    );

    expect(drawn).toEqual(DONATIONS.map(({ currency }) => CURRENCY_ICON_PATHS[currency]));
  });

  it('keeps every quote word for word, emoji included', async () => {
    const element = await render();
    const quotes = [...element.querySelectorAll('blockquote p')].map(quote => quote.textContent);

    expect(quotes).toEqual(TESTIMONIALS.map(({ quote }) => quote));
  });

  it('has no emoji outside the quotes', async () => {
    const element = await render();
    element.querySelectorAll('blockquote').forEach(quote => quote.remove());

    expect(element.textContent).not.toMatch(EMOJI);
  });
});
