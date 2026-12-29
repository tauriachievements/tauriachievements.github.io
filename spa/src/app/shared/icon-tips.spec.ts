import { describe, expect, it } from 'vitest';
import { tipPosition } from './icon-tips';

const VIEWPORT = { width: 1000, height: 600 };
const TIP = { width: 300, height: 100 };

function anchor(left: number, top: number, width = 24, height = 24) {
  return { left, top, right: left + width, bottom: top + height };
}

describe('tipPosition', () => {
  it('opens under the icon, centred on it and inside the screen', () => {
    expect(tipPosition(TIP, anchor(500, 200), VIEWPORT, false)).toEqual({ left: 362, top: 230 });
    expect(tipPosition(TIP, anchor(0, 200), VIEWPORT, false)).toEqual({ left: 8, top: 230 });
    expect(tipPosition(TIP, anchor(980, 200), VIEWPORT, false)).toEqual({ left: 692, top: 230 });
  });

  it('opens over the icon when there is no room under it', () => {
    expect(tipPosition(TIP, anchor(500, 520), VIEWPORT, false)).toEqual({ left: 362, top: 414 });
  });

  it('opens to the right of a name that asks for it, so the names under it stay readable', () => {
    expect(tipPosition(TIP, anchor(100, 200, 180), VIEWPORT, true)).toEqual({ left: 286, top: 200 });
    expect(tipPosition(TIP, anchor(100, 560, 180), VIEWPORT, true)).toEqual({ left: 286, top: 492 });
  });

  it('opens under the name when the right side is too narrow', () => {
    expect(tipPosition(TIP, anchor(600, 200, 180), VIEWPORT, true)).toEqual({ left: 540, top: 230 });
  });
});
