import { describe, expect, it } from 'vitest';
import { ROUND_TIP } from './brushSettings';
import { hash2, tipCoverage, valueNoise } from './brushTip';

describe('brush tip', () => {
  it('hashes lattice points to repeatable values in 0..1', () => {
    expect(hash2(3, 7)).toBe(hash2(3, 7));
    expect(hash2(3, 7)).not.toBe(hash2(7, 3));
    for (let i = -5; i < 5; i++) {
      const v = hash2(i, i * 31);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('value noise equals the hash at lattice points and stays in 0..1 between them', () => {
    expect(valueNoise(4, 9)).toBeCloseTo(hash2(4, 9));
    const v = valueNoise(4.3, 9.6);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
  });

  it('without grain: full inside, fading over the soft edge, none outside', () => {
    expect(tipCoverage(ROUND_TIP, 0, 0, 10, 0.5, 0, 0)).toBe(0.5);
    expect(tipCoverage(ROUND_TIP, 9, 0, 10, 1, 0, 0)).toBeCloseTo(0.5); // soft edge = 2 px
    expect(tipCoverage(ROUND_TIP, 0, 11, 10, 1, 0, 0)).toBe(0);
  });

  it('a flat nib is an ellipse along its angle', () => {
    const flat = { ...ROUND_TIP, hardness: 1, roundness: 0.25, angle: 0 }; // horizontal nib
    expect(tipCoverage(flat, 5, 0, 10, 1, 0, 0)).toBe(1); // along the nib: inside
    expect(tipCoverage(flat, 0, 5, 10, 1, 0, 0)).toBe(0); // across: only 2.5 px from the centre
    const turned = { ...flat, angle: Math.PI / 2 }; // vertical nib
    expect(tipCoverage(turned, 0, 5, 10, 1, 0, 0)).toBe(1);
  });

  it('grain only removes coverage, by up to `grain`', () => {
    const grainy = { ...ROUND_TIP, grain: 0.8, grainScale: 2 };
    for (let x = 0; x < 20; x += 1.7) {
      const c = tipCoverage(grainy, 0, 0, 10, 1, x, x * 0.5);
      expect(c).toBeLessThanOrEqual(1);
      expect(c).toBeGreaterThanOrEqual(0.2 - 1e-9);
    }
  });
});
