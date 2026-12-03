import { TILE_SIZE } from '../config';
import { intersect, type Rect } from '../workspace/coords';
import { invertAffine, transformRect, type Affine, type Size } from './inheritedBlock';
import { tileCoords, tilesInRect, type TileKey, type TileSlot } from './tiles';

/**
 * Layer placement (Transform, Refit, Flip X/Y) is destructive: the layer's
 * pixels are resampled once, through an affine map in canvas pixels, into
 * new tiles. Afterwards the layer is ordinary tiles again, so compositing is
 * unchanged. (The inherited block, by contrast, keeps its placement and is
 * resampled every frame.)
 *
 * This module is pure: the maps and which old tiles each new tile reads.
 * The GPU does the sampling (bilinear; exact for flips, whose sample points
 * land on texel centres).
 */

export const IDENTITY: Affine = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

/** Mirror the canvas left–right (x) or top–bottom (y). */
export function flipAffine(axis: 'x' | 'y', canvas: Size): Affine {
  return axis === 'x' ? { a: -1, b: 0, c: 0, d: 1, e: canvas.width, f: 0 } : { a: 1, b: 0, c: 0, d: -1, e: 0, f: canvas.height };
}

/**
 * The smallest rectangle (canvas px) holding every pixel with any coverage,
 * from tiles read back as premultiplied RGBA (null = no pixels), or null if
 * the layer is empty.
 */
export function contentBounds(tiles: Iterable<[TileKey, Uint8Array | null]>): Rect | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [key, rgba] of tiles) {
    if (!rgba) continue;
    const { tx, ty } = tileCoords(key);
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        if (rgba[(y * TILE_SIZE + x) * 4 + 3] === 0) continue;
        const cx = tx * TILE_SIZE + x;
        const cy = ty * TILE_SIZE + y;
        if (cx < x0) x0 = cx;
        if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy;
        if (cy > y1) y1 = cy;
      }
    }
  }
  return x1 < x0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * "Refit": scale `bounds` (the layer's content) to fit inside the canvas,
 * keeping its aspect ratio, and centre it. The move is rounded to whole
 * pixels, so content that already fits at 1:1 is only shifted (exact).
 */
export function fitAffine(bounds: Rect, canvas: Size): Affine {
  const s = Math.min(canvas.width / bounds.width, canvas.height / bounds.height);
  const e = Math.round(canvas.width / 2 - s * (bounds.x + bounds.width / 2));
  const f = Math.round(canvas.height / 2 - s * (bounds.y + bounds.height / 2));
  return { a: s, b: 0, c: 0, d: s, e, f };
}

/**
 * The pixels inside `bounds` as straight (not premultiplied) RGBA, row by
 * row, from tiles read back as premultiplied RGBA: an image for previewing
 * a layer transform with the 2D canvas API.
 */
export function contentImage(tiles: Iterable<[TileKey, Uint8Array | null]>, bounds: Rect): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(bounds.width * bounds.height * 4);
  for (const [key, rgba] of tiles) {
    if (!rgba) continue;
    const { tx, ty } = tileCoords(key);
    const part = intersect({ x: tx * TILE_SIZE, y: ty * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE }, bounds);
    if (!part) continue;
    for (let y = part.y; y < part.y + part.height; y++) {
      for (let x = part.x; x < part.x + part.width; x++) {
        const i = ((y - ty * TILE_SIZE) * TILE_SIZE + (x - tx * TILE_SIZE)) * 4;
        const a = rgba[i + 3]!;
        if (a === 0) continue;
        const o = ((y - bounds.y) * bounds.width + (x - bounds.x)) * 4;
        out[o] = (rgba[i]! * 255) / a;
        out[o + 1] = (rgba[i + 1]! * 255) / a;
        out[o + 2] = (rgba[i + 2]! * 255) / a;
        out[o + 3] = a;
      }
    }
  }
  return out;
}

/** A new tile and the old tiles (by key) its pixels are sampled from. */
export interface ResamplePlanTile {
  key: TileKey;
  sources: TileKey[];
}

/** A new tile to produce on the GPU: `dst` (just allocated) from `sources` (the layer's old tiles). */
export interface ResampleJob {
  key: TileKey;
  dst: TileSlot;
  sources: { key: TileKey; src: TileSlot }[];
}

/** GPU work for one resampled layer: every new pixel p is the old layer sampled at `toSource(p)`. */
export interface LayerResample {
  toSource: Affine;
  canvas: Size;
  jobs: ResampleJob[];
}

/**
 * The new tiles of a layer moved by `m` (old canvas px → new canvas px).
 * Pixels outside the canvas stay transparent, and new tiles that nothing
 * lands on are left out (no tile = transparent).
 */
export function planResample(tiles: Iterable<TileKey>, m: Affine, canvas: Size): ResamplePlanTile[] {
  const present = new Set(tiles);
  const canvasRect: Rect = { x: 0, y: 0, ...canvas };
  const toSource = invertAffine(m);

  // New tiles that some old tile lands on (grown a pixel: bilinear sampling reaches one pixel out).
  const candidates = new Set<TileKey>();
  for (const key of present) {
    const content = intersect(tileRect(key), canvasRect);
    if (!content) continue;
    const landed = intersect(transformRect(m, grow(content)), canvasRect);
    if (landed) for (const k of keysUnder(landed)) candidates.add(k);
  }

  const plan: ResamplePlanTile[] = [];
  for (const key of [...candidates].sort((a, b) => a - b)) {
    const inCanvas = intersect(tileRect(key), canvasRect)!;
    const read = grow(transformRect(toSource, inCanvas));
    const sources = keysUnder(read).filter((k) => present.has(k));
    if (sources.length > 0) plan.push({ key, sources });
  }
  return plan;
}

function tileRect(key: TileKey): Rect {
  const { tx, ty } = tileCoords(key);
  return { x: tx * TILE_SIZE, y: ty * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE };
}

function grow(r: Rect): Rect {
  return { x: r.x - 1, y: r.y - 1, width: r.width + 2, height: r.height + 2 };
}

/** Keys of the tiles in the canvas's tile grid that `r` overlaps. */
function keysUnder(r: Rect): TileKey[] {
  return tilesInRect(r.x, r.y, r.x + r.width, r.y + r.height);
}
