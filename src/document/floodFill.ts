import { TILE_SIZE } from '../config';
import type { Rect } from '../workspace/coords';
import { tileKey, type TileKey } from './tiles';

/**
 * The paint bucket's region: the pixels connected to the tapped one that
 * look like it, on one layer. Pure (tiles in, mask out), so it is
 * unit-tested; the fill itself is then committed like a brush stroke.
 *
 * It works through a 1-byte-per-pixel mask and reads pixels straight from
 * the layer's tiles, never a full RGBA copy of the canvas (16 MB for a
 * 4096² canvas instead of 64 MB, which matters on iPad).
 */

/** How different a pixel may be from the tapped one and still be filled (0..1, per premultiplied channel). */
export const FILL_TOLERANCE = 0.12;

/** The fill: 255 where it paints, 0 elsewhere, `rect.width × rect.height` row by row. */
export interface FillMask {
  rect: Rect;
  mask: Uint8Array;
}

/** The layer's tiles by key: premultiplied RGBA, or absent/null for transparent. */
export type LayerPixels = ReadonlyMap<TileKey, Uint8Array | null>;

// The mask's pixel states while filling.
// 0: a different colour (blocked)
const OPEN = 1; // the tapped colour, not reached (yet)
const GROWN = 2; // the 1 px grown around the fill
const FILLED = 255;

/**
 * Fill from `seed` (canvas px) on a `width` × `height` layer: every pixel
 * connected to it (4-neighbours) whose colour is within `tolerance` of the
 * seed pixel's, then grown by 1 px so the fill tucks under the anti-aliased
 * edges of lines instead of leaving a light halo. An empty layer fills
 * completely. Null if the seed is outside the layer.
 */
export function floodFill(pixels: LayerPixels, width: number, height: number, seed: { x: number; y: number }, tolerance = FILL_TOLERANCE): FillMask | null {
  const sx = Math.floor(seed.x);
  const sy = Math.floor(seed.y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;

  // 1. Which pixels have the tapped colour (compared once each, tile by tile).
  const mask = classify(pixels, width, height, seedColour(pixels, sx, sy), tolerance * 255);

  // 2. Scanline fill: fill a whole run of a row, then look for runs above and below it.
  let minX = sx, maxX = sx, minY = sy, maxY = sy;
  const stack: [number, number][] = [[sx, sy]];
  while (stack.length > 0) {
    const [x, y] = stack.pop()!;
    const row = y * width;
    if (mask[row + x] !== OPEN) continue;
    let left = x;
    while (left > 0 && mask[row + left - 1] === OPEN) left--;
    let right = x;
    while (right < width - 1 && mask[row + right + 1] === OPEN) right++;
    mask.fill(FILLED, row + left, row + right + 1);
    minX = Math.min(minX, left);
    maxX = Math.max(maxX, right);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    for (const ny of [y - 1, y + 1]) {
      if (ny < 0 || ny >= height) continue;
      // One seed per run of open pixels in the neighbouring row.
      let inRun = false;
      for (let nx = left; nx <= right; nx++) {
        const open = mask[ny * width + nx] === OPEN;
        if (open && !inRun) stack.push([nx, ny]);
        inRun = open;
      }
    }
  }

  // 3. Grow by one pixel (4-neighbours), within the bounds plus that pixel.
  minX = Math.max(0, minX - 1);
  maxX = Math.min(width - 1, maxX + 1);
  minY = Math.max(0, minY - 1);
  maxY = Math.min(height - 1, maxY + 1);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const i = y * width + x;
      if (mask[i] === FILLED) continue;
      const nextToFill =
        (x > 0 && mask[i - 1] === FILLED) ||
        (x < width - 1 && mask[i + 1] === FILLED) ||
        (y > 0 && mask[i - width] === FILLED) ||
        (y < height - 1 && mask[i + width] === FILLED);
      if (nextToFill) mask[i] = GROWN;
    }
  }

  // 4. Cut out the bounding rect.
  const rect = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  const out = new Uint8Array(rect.width * rect.height);
  for (let y = 0; y < rect.height; y++) {
    const row = (minY + y) * width + minX;
    for (let x = 0; x < rect.width; x++) {
      const v = mask[row + x];
      out[y * rect.width + x] = v === FILLED || v === GROWN ? 255 : 0;
    }
  }
  return { rect, mask: out };
}

type Rgba = [number, number, number, number];

/** The tapped pixel's premultiplied RGBA (transparent where the layer has no tile). */
function seedColour(pixels: LayerPixels, x: number, y: number): Rgba {
  const tile = pixels.get(tileKey(Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE)));
  if (!tile) return [0, 0, 0, 0];
  const i = ((y % TILE_SIZE) * TILE_SIZE + (x % TILE_SIZE)) * 4;
  return [tile[i]!, tile[i + 1]!, tile[i + 2]!, tile[i + 3]!];
}

/** A mask with OPEN where a pixel is within `limit` of `colour` in every channel, 0 elsewhere. */
function classify(pixels: LayerPixels, width: number, height: number, colour: Rgba, limit: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  const [r, g, b, a] = colour;
  const transparentMatches = r <= limit && g <= limit && b <= limit && a <= limit;
  for (let ty = 0; ty * TILE_SIZE < height; ty++) {
    for (let tx = 0; tx * TILE_SIZE < width; tx++) {
      const tile = pixels.get(tileKey(tx, ty));
      const x0 = tx * TILE_SIZE;
      const y0 = ty * TILE_SIZE;
      const x1 = Math.min(width, x0 + TILE_SIZE);
      const y1 = Math.min(height, y0 + TILE_SIZE);
      for (let y = y0; y < y1; y++) {
        if (!tile) {
          if (transparentMatches) mask.fill(OPEN, y * width + x0, y * width + x1);
          continue;
        }
        let i = ((y - y0) * TILE_SIZE) * 4;
        for (let x = x0; x < x1; x++, i += 4) {
          const same =
            Math.abs(tile[i]! - r) <= limit &&
            Math.abs(tile[i + 1]! - g) <= limit &&
            Math.abs(tile[i + 2]! - b) <= limit &&
            Math.abs(tile[i + 3]! - a) <= limit;
          if (same) mask[y * width + x] = OPEN;
        }
      }
    }
  }
  return mask;
}
