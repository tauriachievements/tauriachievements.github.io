import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RowImagesDirective } from './row-images.directive';

@Component({
  imports: [RowImagesDirective],
  template: `
    <table>
      <tbody appRowImages=".icon img">
        @for (row of rows(); track row) {
          <tr [id]="row">
            <td><img class="portrait" src="portrait.png" alt="" loading="lazy" /></td>
            <td>
              @for (icon of [1, 2, 3, 4, 5]; track icon) {
                <span class="icon"><img [src]="row + icon + '.png'" alt="" loading="lazy" /></span>
              }
            </td>
          </tr>
        }
      </tbody>
    </table>
  `
})
class HostComponent {
  readonly rows = signal(['first', 'second', 'third']);
}

let notify: (entries: Array<{ target: Element; isIntersecting: boolean }>) => void;

class FakeIntersectionObserver {
  constructor(callback: typeof notify) {
    notify = callback;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const settled = () => Promise.resolve().then(() => Promise.resolve());

async function render() {
  const fixture = TestBed.createComponent(HostComponent);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
  const element: HTMLElement = fixture.nativeElement;
  const icons = (row: string) => [...element.querySelectorAll<HTMLImageElement>(`#${row} .icon img`)];
  return {
    fixture,
    element,
    icons,
    held: (row: string) => icons(row).map(icon => icon.getAttribute('data-held')),
    reach: async (...rows: string[]) => {
      notify(rows.flatMap(icons).map(icon => ({ target: icon.parentElement!, isIntersecting: !icon.closest('.hidden-column') })));
      await settled();
    },
    download: async (...images: HTMLImageElement[]) => {
      images.forEach(image => image.setAttribute('data-loaded', ''));
      await settled();
    }
  };
}

const all = (state: string | null) => Array(5).fill(state);

describe('RowImagesDirective', () => {
  beforeEach(() => vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it('holds back the images of every row before the page is drawn, and leaves other images alone', async () => {
    const { element, held } = await render();
    await settled();

    expect([held('first'), held('second'), held('third')]).toEqual([all('waiting'), all('waiting'), all('waiting')]);
    expect(element.querySelector('.portrait')!.hasAttribute('data-held')).toBe(false);
  });

  it('downloads the rows in reach from the top down', async () => {
    const { icons, held, reach, download } = await render();
    await settled();
    await reach('second', 'first');

    expect(held('first')).toEqual(all('loading'));
    expect(icons('first').map(icon => icon.loading)).toEqual(Array(5).fill('eager'));
    expect(held('second')).toEqual(['loading', 'waiting', 'waiting', 'waiting', 'waiting']);

    await download(icons('first')[0], icons('first')[1]);
    expect(held('second')).toEqual(['loading', 'loading', 'loading', 'waiting', 'waiting']);
    expect(held('third')).toEqual(all('waiting'));
  });

  it('shows a row all at once, and never before the row above it', async () => {
    const { icons, held, reach, download } = await render();
    await settled();
    await reach('first', 'second');

    await download(...icons('second'));
    await download(...icons('first').slice(1));
    expect(held('first')).toEqual(all('loading'));
    expect(held('second').every(state => state !== null)).toBe(true);

    await download(icons('first')[0]);
    expect(held('first')).toEqual(all(null));
    expect(held('second')).toEqual(all(null));
  });

  it('never holds back a row the browser already has', async () => {
    const { icons, held } = await render();
    icons('second').forEach(icon => icon.setAttribute('data-loaded', ''));
    await settled();

    expect(held('first')).toEqual(all('waiting'));
    expect(held('second')).toEqual(all(null));
  });

  it('leaves the images of a hidden column alone and does not wait for them', async () => {
    const { icons, held, reach, download } = await render();
    const hiddenFrame = icons('first')[4].parentElement!;
    hiddenFrame.classList.add('hidden-column');
    await settled();
    await reach('first');

    expect(held('first')).toEqual(['loading', 'loading', 'loading', 'loading', 'waiting']);
    expect(icons('first')[4].loading).not.toBe('eager');

    await download(...icons('first').slice(0, 4));
    expect(held('first')).toEqual([null, null, null, null, 'waiting']);

    hiddenFrame.classList.remove('hidden-column');
    await reach('first');
    expect(held('first')).toEqual([null, null, null, null, 'loading']);
  });

  it('holds back the images of a row that comes later', async () => {
    const { fixture, held } = await render();
    await settled();
    fixture.componentInstance.rows.set(['fourth', 'first']);
    fixture.detectChanges();
    await settled();

    expect(held('fourth')).toEqual(all('waiting'));
  });

  it('holds back a row whose pictures change', async () => {
    const { icons, held, reach, download } = await render();
    await settled();
    await reach('first');
    await download(...icons('first'));
    expect(held('first')).toEqual(all(null));

    icons('first')[2].setAttribute('src', 'other.png');
    icons('first')[2].removeAttribute('data-loaded');
    await settled();

    expect(held('first')).toEqual(['loading', 'loading', 'waiting', 'loading', 'loading']);

    await reach('first');
    await download(icons('first')[2]);
    expect(held('first')).toEqual(all(null));
  });

  it('does not queue a row again whose images it has shown before', async () => {
    const { fixture, icons, held, reach, download } = await render();
    await settled();
    await reach('first');
    await download(...icons('first'));

    fixture.componentInstance.rows.set(['second']);
    fixture.detectChanges();
    await settled();
    fixture.componentInstance.rows.set(['second', 'first']);
    fixture.detectChanges();
    await settled();

    expect(icons('first').some(icon => icon.hasAttribute('data-loaded'))).toBe(false);
    expect(held('first')).toEqual(all(null));
  });

  it('lets an image it has shown before skip the queue', async () => {
    const { icons, held, reach, download } = await render();
    await settled();
    await reach('first');
    await download(...icons('first'));

    icons('third')[4].setAttribute('src', 'first1.png');
    await reach('second', 'third');

    expect(held('second')).toEqual(all('loading'));
    expect(held('third')).toEqual(['waiting', 'waiting', 'waiting', 'waiting', 'loading']);
  });

  it('stops waiting for an image that takes longer than 10 seconds', async () => {
    vi.useFakeTimers();
    const { icons, held, reach, download } = await render();
    await settled();
    await reach('first');
    await download(...icons('first').slice(1));

    vi.advanceTimersByTime(9_999);
    await settled();
    expect(held('first')).toEqual(all('loading'));

    vi.advanceTimersByTime(1);
    await settled();
    expect(held('first')).toEqual(all(null));
  });
});
