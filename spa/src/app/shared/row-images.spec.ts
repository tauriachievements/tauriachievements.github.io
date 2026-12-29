import { describe, expect, it } from 'vitest';
import { RowImageState, nextRowImages } from './row-images';

const states: Record<string, RowImageState> = { w: 'waiting', l: 'loading', s: 'settled' };

function step(rows: string[], downloadsAtOnce = 3) {
  const images = rows.map((row, rowIndex) => [...row].map((state, index) => ({ name: `${rowIndex + 1}${'abc'[index]}`, state: states[state] })));
  const { start, show } = nextRowImages(images, image => image.state, downloadsAtOnce);
  return { start: start.map(image => image.name), show: show.map(image => image.name) };
}

describe('nextRowImages', () => {
  it('starts the first images, row by row', () => {
    expect(step(['ww', 'ww', 'ww'])).toEqual({ start: ['1a', '1b', '2a'], show: [] });
  });

  it('starts only as many as there is room for beside the ones downloading', () => {
    expect(step(['sl', 'lw', 'ww'])).toEqual({ start: ['2b'], show: [] });
    expect(step(['ll', 'lw'])).toEqual({ start: [], show: [] });
    expect(step(['ll', 'll', 'ww'])).toEqual({ start: [], show: [] });
  });

  it('shows a row once all of it has settled', () => {
    expect(step(['ss', 'sl']).show).toEqual(['1a', '1b']);
    expect(step(['ss', 'ss', 'll']).show).toEqual(['1a', '1b', '2a', '2b']);
  });

  it('never shows a row before the one above it', () => {
    expect(step(['sl', 'ss', 'ss']).show).toEqual([]);
    expect(step(['ss', 'sl', 'ss']).show).toEqual(['1a', '1b']);
  });
});
