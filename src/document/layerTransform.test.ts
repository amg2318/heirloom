import { describe, expect, it } from 'vitest';
import { applyAffine, type Affine } from './inheritedBlock';
import { flipAffine, IDENTITY, planResample } from './layerTransform';
import { tileKey } from './tiles';

const canvas = { width: 1024, height: 512 }; // 4 × 2 tiles of 256

describe('flipAffine', () => {
  it('mirrors pixel centres onto pixel centres', () => {
    // Pixel 0's centre (0.5) lands on the last pixel's centre (1023.5).
    expect(applyAffine(flipAffine('x', canvas), 0.5, 10.5)).toEqual({ x: 1023.5, y: 10.5 });
    expect(applyAffine(flipAffine('y', canvas), 10.5, 0.5)).toEqual({ x: 10.5, y: 511.5 });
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
