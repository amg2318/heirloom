import type { BrushTip } from './brushSettings';

/**
 * The brush tip's coverage of one pixel: the same formula as the dab shaders
 * (DAB_WGSL and DAB_FS, which must agree with this file), in TypeScript so
 * the Brushes menu can draw previews on the CPU and tests can check it.
 *
 *   coverage = edge falloff × opacity × (1 − grain × (1 − noise(pixel / grainScale)))
 *
 * The edge falloff is measured in the nib's own frame: rotated by `angle`
 * and squashed across by `roundness`, so a flat nib makes an ellipse.
 *
 * The grain is value noise fixed to canvas pixels, not to the stroke, so
 * painting over an area again shows the same paper texture.
 */

/** A pseudo-random value 0..1 for an integer lattice point (same 32-bit hash as the shaders). */
export function hash2(x: number, y: number): number {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) >>> 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  n = (n ^ (n >>> 16)) >>> 0;
  return n / 4294967296;
}

/** Smooth value noise 0..1: the hash at lattice points, blended with a smoothstep. */
export function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash2(ix, iy) + (hash2(ix + 1, iy) - hash2(ix, iy)) * sx;
  const bottom = hash2(ix, iy + 1) + (hash2(ix + 1, iy + 1) - hash2(ix, iy + 1)) * sx;
  return top + (bottom - top) * sy;
}

/**
 * Coverage 0..1 of the pixel at canvas position (px, py), which is at
 * offset (dx, dy) from the centre of a dab with this radius and opacity.
 */
export function tipCoverage(tip: BrushTip, dx: number, dy: number, radius: number, opacity: number, px: number, py: number): number {
  // Into the nib's frame: along the nib, and across it (stretched by 1/roundness).
  const c = Math.cos(tip.angle);
  const s = Math.sin(tip.angle);
  const along = c * dx + s * dy;
  const across = (-s * dx + c * dy) / tip.roundness;
  const distance = Math.hypot(along, across);
  // At least one pixel of anti-aliasing across the nib too (1 px there is 1/roundness here).
  const softEdge = Math.max(radius * (1 - tip.hardness), 1 / tip.roundness);
  const edge = Math.min(1, Math.max(0, (radius - distance) / softEdge));
  const grain = 1 - tip.grain * (1 - valueNoise(px / tip.grainScale, py / tip.grainScale));
  return edge * opacity * grain;
}
