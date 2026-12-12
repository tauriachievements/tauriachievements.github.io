import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SNOWFLAKE_COUNT, snowflakes } from './christmas';
import { SnowfallComponent } from './snowfall.component';

function render(): HTMLElement {
  const fixture = TestBed.createComponent(SnowfallComponent);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('SnowfallComponent', () => {
  it('drops every flake where snowflakes places it', () => {
    const flakes = Array.from(render().querySelectorAll<HTMLElement>('.snowflake'));

    expect(flakes).toHaveLength(SNOWFLAKE_COUNT);
    expect(flakes.map(flake => flake.style.left)).toEqual(snowflakes(SNOWFLAKE_COUNT).map(flake => `${flake.left}%`));
  });

  it('hands each flake its size, speed and drift', () => {
    const flake = render().querySelector<HTMLElement>('.snowflake')!;
    const [first] = snowflakes(SNOWFLAKE_COUNT);

    expect(flake.style.getPropertyValue('--size')).toBe(`${first.size}px`);
    expect(flake.style.getPropertyValue('--fall')).toBe(`${first.fall}s`);
    expect(flake.style.getPropertyValue('--sway')).toBe(`${first.sway}s`);
    expect(flake.style.getPropertyValue('--drift')).toBe(`${first.drift}px`);
    expect(flake.style.getPropertyValue('--delay')).toBe(`${first.delay}s`);
    expect(flake.style.opacity).toBe(`${first.opacity}`);
  });

  it('is decoration only, hidden from screen readers', () => {
    expect(render().getAttribute('aria-hidden')).toBe('true');
  });
});
