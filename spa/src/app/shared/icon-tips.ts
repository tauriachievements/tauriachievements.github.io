const VIEWPORT_MARGIN = 8;
const ANCHOR_GAP = 6;

export interface TipSize {
  width: number;
  height: number;
}

export type TipAnchor = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

export interface TipPosition {
  left: number;
  top: number;
}

export function tipPosition(tip: TipSize, anchor: TipAnchor, viewport: TipSize, beside: boolean): TipPosition {
  const right = anchor.right + ANCHOR_GAP;
  if (beside && right + tip.width + VIEWPORT_MARGIN <= viewport.width) {
    return { left: right, top: Math.max(VIEWPORT_MARGIN, Math.min(anchor.top, viewport.height - tip.height - VIEWPORT_MARGIN)) };
  }

  const below = anchor.bottom + ANCHOR_GAP;
  const top = below + tip.height + VIEWPORT_MARGIN > viewport.height ? anchor.top - ANCHOR_GAP - tip.height : below;
  const centred = (anchor.left + anchor.right) / 2 - tip.width / 2;
  return {
    left: Math.max(VIEWPORT_MARGIN, Math.min(centred, viewport.width - tip.width - VIEWPORT_MARGIN)),
    top: Math.max(VIEWPORT_MARGIN, top)
  };
}
