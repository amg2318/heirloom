import { describe, expect, it } from 'vitest';
import { TILE_SIZE } from '../config';
import { floodFill, type LayerPixels } from './floodFill';
import { tileKey } from './tiles';

/** A one-tile layer with opaque black pixels where `ink(x, y)` is true. */
function layer(ink: (x: number, y: number) => boolean): LayerPixels {
  const tile = new Uint8Array(TILE_SIZE * TILE_SIZE * 4);
  for (let y = 0; y < TILE_SIZE; y++) for (let x = 0; x < TILE_SIZE; x++) if (ink(x, y)) tile[(y * TILE_SIZE + x) * 4 + 3] = 255;
  return new Map([[tileKey(0, 0), tile]]);
}

/** A 1 px outline of the square 20..40 (inclusive), with an optional gap in its top edge. */
const square = (gap = false) => (x: number, y: number): boolean => {
  const onEdge = (x === 20 || x === 40) && y >= 20 && y <= 40 ? true : (y === 20 || y === 40) && x >= 20 && x <= 40;
  return onEdge && !(gap && y === 20 && x === 30);
};

const filled = (f: ReturnType<typeof floodFill>, x: number, y: number): boolean => {
  if (!f) return false;
  const { rect, mask } = f;
  if (x < rect.x || y < rect.y || x >= rect.x + rect.width || y >= rect.y + rect.height) return false;
  return mask[(y - rect.y) * rect.width + (x - rect.x)] === 255;
};

describe('floodFill', () => {
  it('fills inside a closed outline, grown 1 px under the line', () => {
    const f = floodFill(layer(square()), 64, 64, { x: 30, y: 30 })!;
    expect(filled(f, 30, 30)).toBe(true);
    expect(filled(f, 21, 21)).toBe(true);
    expect(filled(f, 20, 30)).toBe(true); // the line itself (grown into)
    expect(filled(f, 19, 30)).toBe(false); // outside
    expect(f.rect).toEqual({ x: 20, y: 20, width: 21, height: 21 });
  });

  it('leaks through a gap in the outline', () => {
    const f = floodFill(layer(square(true)), 64, 64, { x: 30, y: 30 })!;
    expect(filled(f, 5, 5)).toBe(true);
  });

  it('fills the whole layer when it is empty (no tiles at all)', () => {
    const f = floodFill(new Map(), 100, 50, { x: 10, y: 10 })!;
    expect(f.rect).toEqual({ x: 0, y: 0, width: 100, height: 50 });
    expect(f.mask.every((v) => v === 255)).toBe(true);
  });

  it('fills a line when tapped on it, not the space around', () => {
    const f = floodFill(layer(square()), 64, 64, { x: 20, y: 30 })!;
    expect(filled(f, 40, 40)).toBe(true); // the whole outline is connected
    expect(filled(f, 30, 30)).toBe(false); // the inside is a different colour
  });

  it('ignores taps outside the layer', () => {
    expect(floodFill(new Map(), 10, 10, { x: -1, y: 3 })).toBeNull();
    expect(floodFill(new Map(), 10, 10, { x: 3, y: 10 })).toBeNull();
  });
});
