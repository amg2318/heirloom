import { describe, expect, it } from 'vitest';
import { applyEffect, createEffect, effectUniforms, isEffect } from './effects';

describe('applyEffect', () => {
  it('grayscale uses Rec. 709 luma', () => {
    const [r, g, b] = applyEffect([1, 0, 0], { kind: 'grayscale' });
    expect(r).toBeCloseTo(0.2126);
    expect(g).toBe(r);
    expect(b).toBe(r);
  });

  it('invert flips each channel', () => {
    expect(applyEffect([0.25, 0.5, 1], { kind: 'invert' })).toEqual([0.75, 0.5, 0]);
  });

  it('posterize rounds each channel to one of `levels` values', () => {
    // 3 levels: 0, 0.5, 1.
    expect(applyEffect([0.2, 0.3, 0.9], { kind: 'posterize', levels: 3 })).toEqual([0, 0.5, 1]);
    // Fewer than 2 levels behaves as 2 (black or white per channel).
    expect(applyEffect([0.4, 0.6, 0], { kind: 'posterize', levels: 1 })).toEqual([0, 1, 0]);
  });
});

describe('effect helpers', () => {
  it('packs shader ids, 0 for no effect', () => {
    expect(effectUniforms(null)).toEqual([0, 0]);
    expect(effectUniforms({ kind: 'invert' })).toEqual([2, 0]);
    expect(effectUniforms({ kind: 'posterize', levels: 6 })).toEqual([3, 6]);
  });

  it('creates posterize with default levels', () => {
    expect(createEffect('posterize')).toEqual({ kind: 'posterize', levels: 4 });
    expect(createEffect('grayscale')).toEqual({ kind: 'grayscale' });
  });

  it('recognises saved effects', () => {
    expect(isEffect({ kind: 'grayscale' })).toBe(true);
    expect(isEffect({ kind: 'posterize', levels: 3 })).toBe(true);
    expect(isEffect({ kind: 'posterize' })).toBe(false);
    expect(isEffect({ kind: 'blur' })).toBe(false);
    expect(isEffect(null)).toBe(false);
  });
});
