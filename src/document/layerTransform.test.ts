import { describe, expect, it } from 'vitest';
import { applyAffine, type Affine } from './inheritedBlock';
import { TILE_SIZE } from '../config';
import { contentBounds, contentImage, fitAffine, flipAffine, IDENTITY, planResample } from './layerTransform';
import { tileKey } from './tiles';

const canvas = { width: 1024, height: 512 }; // 4 × 2 tiles of 256

describe('flipAffine', () => {
  it('mirrors pixel centres onto pixel centres', () => {
    // Pixel 0's centre (0.5) lands on the last pixel's centre (1023.5).
    expect(applyAffine(flipAffine('x', canvas), 0.5, 10.5)).toEqual({ x: 1023.5, y: 10.5 });
    expect(applyAffine(flipAffine('y', canvas), 10.5, 0.5)).toEqual({ x: 10.5, y: 511.5 });
  });
});

describe('contentBounds', () => {
  /** A transparent tile with the given tile-local pixels covered. */
  function tile(...pixels: [number, number][]): Uint8Array {
    const rgba = new Uint8Array(TILE_SIZE * TILE_SIZE * 4);
    for (const [x, y] of pixels) rgba[(y * TILE_SIZE + x) * 4 + 3] = 1;
    return rgba;
  }

  it('spans the covered pixels across tiles, in canvas pixels', () => {
    const bounds = contentBounds([
      [tileKey(0, 0), tile([10, 20])],
      [tileKey(1, 1), tile([5, 7])],
      [tileKey(2, 0), null],
    ]);
    expect(bounds).toEqual({ x: 10, y: 20, width: 256 + 5 - 10 + 1, height: 256 + 7 - 20 + 1 });
  });

  it('is null for an empty layer', () => {
    expect(contentBounds([[tileKey(0, 0), tile()]])).toBeNull();
  });
});

describe('contentImage', () => {
  it('copies the pixels inside the bounds, un-premultiplied', () => {
    const rgba = new Uint8Array(TILE_SIZE * TILE_SIZE * 4);
    rgba.set([64, 0, 32, 128], (2 * TILE_SIZE + 3) * 4); // pixel (3, 2): half-covered (255, 0, 64)
    const image = contentImage([[tileKey(0, 0), rgba]], { x: 3, y: 2, width: 2, height: 1 });
    expect([...image]).toEqual([128, 0, 64, 128, 0, 0, 0, 0]);
  });
});

describe('fitAffine', () => {
  it('scales content up to fit, centred', () => {
    const m = fitAffine({ x: 0, y: 0, width: 100, height: 50 }, canvas); // 1024 × 512
    expect(m.a).toBe(10.24);
    expect(applyAffine(m, 50, 25)).toEqual({ x: 512, y: 256 });
  });

  it('only moves content that already fits at 1:1, by whole pixels', () => {
    expect(fitAffine({ x: 3, y: 0, width: 1024, height: 100 }, canvas)).toEqual({ a: 1, b: 0, c: 0, d: 1, e: -3, f: 206 });
  });
});

describe('planResample', () => {
  it('leaves an untransformed layer on the same tiles, each reading itself and its neighbours', () => {
    const plan = planResample([tileKey(1, 0)], IDENTITY, canvas);
    // The tile's own key, plus the neighbours its grown edge pixel reaches (bilinear).
    expect(plan.map((p) => p.key)).toEqual([tileKey(0, 0), tileKey(1, 0), tileKey(2, 0), tileKey(0, 1), tileKey(1, 1), tileKey(2, 1)]);
    expect(plan.find((p) => p.key === tileKey(1, 0))!.sources).toEqual([tileKey(1, 0)]);
  });

  it('moves a flipped tile to the mirrored column', () => {
    const plan = planResample([tileKey(0, 0)], flipAffine('x', canvas), canvas);
    const main = plan.find((p) => p.key === tileKey(3, 0));
    expect(main?.sources).toEqual([tileKey(0, 0)]);
    // Nothing lands in the far column it came from.
    expect(plan.some((p) => p.key === tileKey(0, 0))).toBe(false);
  });

  it('reads every old tile a new tile can sample when scaling up', () => {
    const double: Affine = { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 };
    const plan = planResample([tileKey(0, 0), tileKey(1, 0)], double, canvas);
    // Old (0,0) covers new tiles (0,0)–(1,1); old (1,0) covers (2,0)–(3,1).
    expect(plan.find((p) => p.key === tileKey(1, 1))!.sources).toEqual([tileKey(0, 0), tileKey(1, 0)]);
    expect(plan.find((p) => p.key === tileKey(3, 1))!.sources).toEqual([tileKey(1, 0)]);
  });

  it('drops content moved off the canvas', () => {
    const off: Affine = { a: 1, b: 0, c: 0, d: 1, e: 5000, f: 0 };
    expect(planResample([tileKey(0, 0)], off, canvas)).toEqual([]);
  });
});
