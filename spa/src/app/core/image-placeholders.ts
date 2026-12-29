export const LOADED_IMAGE_ATTRIBUTE = 'data-loaded';

function isDownloaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 0;
}

function imagesIn(node: Node): HTMLImageElement[] {
  if (node instanceof HTMLImageElement) {
    return [node];
  }
  return node instanceof Element ? Array.from(node.querySelectorAll('img')) : [];
}

function markAddedImages(change: MutationRecord): void {
  for (const image of Array.from(change.addedNodes).flatMap(imagesIn)) {
    if (isDownloaded(image)) {
      image.setAttribute(LOADED_IMAGE_ATTRIBUTE, '');
    }
  }
}

function markChangedImage(change: MutationRecord): void {
  if (change.target instanceof HTMLImageElement) {
    change.target.toggleAttribute(LOADED_IMAGE_ATTRIBUTE, isDownloaded(change.target));
  }
}

export function markSettledImages(document: Document): () => void {
  const mark = (event: Event): void => {
    if (event.target instanceof HTMLImageElement) {
      event.target.setAttribute(LOADED_IMAGE_ATTRIBUTE, '');
    }
  };
  const observer = new MutationObserver(changes =>
    changes.forEach(change => change.type === 'attributes' ? markChangedImage(change) : markAddedImages(change)));

  document.addEventListener('load', mark, true);
  document.addEventListener('error', mark, true);
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset'] });

  return () => {
    document.removeEventListener('load', mark, true);
    document.removeEventListener('error', mark, true);
    observer.disconnect();
  };
}
