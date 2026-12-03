import type { RGB } from './blend';

/**
 * Colour effects, applied at render time (the stored pixels never change).
 * An inherited block can stack several; a layer has at most one.
 *
 * Reference implementation: the GPU shaders (render/webgpu/shaders.ts,
 * render/webgl2/shaders.ts) do the same arithmetic on straight (not
 * premultiplied) colour, so it can be unit-tested here.
 */
export type Effect = { kind: 'grayscale' } | { kind: 'invert' } | { kind: 'posterize'; levels: number };

export type EffectKind = Effect['kind'];

/** Shader-side numeric ids (0 = no effect). */
export const EFFECT_IDS: Record<EffectKind, number> = { grayscale: 1, invert: 2, posterize: 3 };

export const DEFAULT_POSTERIZE_LEVELS = 4;

/** A new effect of `kind`, with default settings. */
export function createEffect(kind: EffectKind): Effect {
  return kind === 'posterize' ? { kind, levels: DEFAULT_POSTERIZE_LEVELS } : { kind };
}

/** The effect's shader uniforms: id, posterize levels (0 for none). */
export function effectUniforms(effect: Effect | null): [number, number] {
  if (!effect) return [0, 0];
  return [EFFECT_IDS[effect.kind], effect.kind === 'posterize' ? effect.levels : 0];
}

/** An effect on a straight (not premultiplied) colour, 0..1. */
export function applyEffect(rgb: RGB, effect: Effect): RGB {
  switch (effect.kind) {
    case 'grayscale': {
      const y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]; // Rec. 709 luma
      return [y, y, y];
    }
    case 'invert':
      return [1 - rgb[0], 1 - rgb[1], 1 - rgb[2]];
    case 'posterize': {
      const n = Math.max(effect.levels, 2) - 1;
      return [Math.floor(rgb[0] * n + 0.5) / n, Math.floor(rgb[1] * n + 0.5) / n, Math.floor(rgb[2] * n + 0.5) / n];
    }
  }
}

export function isEffect(value: unknown): value is Effect {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as { kind?: unknown; levels?: unknown };
  if (e.kind === 'grayscale' || e.kind === 'invert') return true;
  return e.kind === 'posterize' && typeof e.levels === 'number' && Number.isFinite(e.levels);
}
