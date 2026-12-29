import { afterEach, describe, expect, it } from 'vitest';
import { markSettledImages } from './image-placeholders';

describe('markSettledImages', () => {
  let stop: (() => void) | undefined;

  afterEach(() => {
    stop?.();
    document.body.replaceChildren();
  });

  function addImage(): HTMLImageElement {
    const image = document.createElement('img');
    document.body.append(document.createElement('div'));
    document.body.lastElementChild?.append(image);
    return image;
  }

  function setDownloaded(image: HTMLImageElement, downloaded: boolean): void {
    Object.defineProperty(image, 'complete', { value: downloaded, configurable: true });
    Object.defineProperty(image, 'naturalWidth', { value: downloaded ? 36 : 0, configurable: true });
  }

  it('marks an image the browser already has as soon as it is added, before the page is drawn', async () => {
    stop = markSettledImages(document);
    const image = document.createElement('img');
    setDownloaded(image, true);
    const row = document.createElement('div');
    row.append(image);

    document.body.append(row);
    await Promise.resolve();

    expect(image.hasAttribute('data-loaded')).toBe(true);
  });

  it('keeps the placeholder of an added image that is still downloading', async () => {
    stop = markSettledImages(document);
    const image = document.createElement('img');
    setDownloaded(image, false);

    document.body.append(image);
    await Promise.resolve();

    expect(image.hasAttribute('data-loaded')).toBe(false);
  });

  it('brings the placeholder back while an image downloads another picture', async () => {
    stop = markSettledImages(document);
    const image = addImage();
    image.dispatchEvent(new Event('load'));

    setDownloaded(image, false);
    image.setAttribute('src', 'another.png');
    await Promise.resolve();
    expect(image.hasAttribute('data-loaded')).toBe(false);

    image.dispatchEvent(new Event('load'));
    expect(image.hasAttribute('data-loaded')).toBe(true);
  });

  it('marks an image once it has loaded, wherever it sits in the page', () => {
    stop = markSettledImages(document);
    const image = addImage();

    expect(image.hasAttribute('data-loaded')).toBe(false);
    image.dispatchEvent(new Event('load'));

    expect(image.hasAttribute('data-loaded')).toBe(true);
  });

  it('marks an image that failed, so its placeholder stops', () => {
    stop = markSettledImages(document);
    const image = addImage();

    image.dispatchEvent(new Event('error'));

    expect(image.hasAttribute('data-loaded')).toBe(true);
  });

  it('leaves other elements alone', () => {
    stop = markSettledImages(document);
    const frame = document.createElement('iframe');
    document.body.append(frame);

    frame.dispatchEvent(new Event('load'));

    expect(frame.hasAttribute('data-loaded')).toBe(false);
  });

  it('stops marking once stopped', () => {
    markSettledImages(document)();
    const image = addImage();

    image.dispatchEvent(new Event('load'));

    expect(image.hasAttribute('data-loaded')).toBe(false);
  });
});
