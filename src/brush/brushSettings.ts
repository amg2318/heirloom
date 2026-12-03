import type { PressureCurvePreset } from './pressureCurve';

/**
 * How one dab covers the pixels under it (see the dab shaders and
 * `tipCoverage` in brushTip.ts, which must agree).
 */
export interface BrushTip {
  /** Fraction of the radius that is fully opaque; the rest fades out. */
  hardness: number;
  /** 0..1: how strongly the paper grain cuts into the coverage (0 = smooth). */
  grain: number;
  /** Size of the grain in canvas pixels. */
  grainScale: number;
  /** Spray: each dab is replaced by this many tiny dots per 10 px of radius (0 = solid dabs). */
  scatter: number;
  /** Width of the nib across / along it: 1 = round, smaller = a flat chisel (like a marker). */
  roundness: number;
  /** The flat nib's angle (radians, clockwise from horizontal); unused when round. */
  angle: number;
}

/** The original round brush: a hard edge, no grain. */
export const ROUND_TIP: BrushTip = { hardness: 0.8, grain: 0, grainScale: 1, scatter: 0, roundness: 1, angle: 0 };

export interface BrushSettings {
  /** Maximum dab diameter in document pixels (reached at full effective pressure). */
  diameter: number;
  /** Stroke opacity 0..1, applied once when the stroke is composited (no build-up). */
  opacity: number;
  /** Dab spacing as a fraction of the dab diameter. */
  spacing: number;
  pressureCurve: PressureCurvePreset;
  pressureAffectsSize: boolean;
  pressureAffectsOpacity: boolean;
  /** Diameter at zero pressure, as a fraction of `diameter`. */
  minSizeFraction: number;
  /** Dab opacity at zero pressure, as a fraction of full. */
  minOpacityFraction: number;
  /**
   * Effective pressure (after the curve) at which opacity reaches full, 0..1.
   * 1: only the hardest press is fully opaque. Lower: a lighter press is enough.
   */
  fullOpacityPressure: number;
  /** Stabilizer amount 0..1. */
  smoothing: number;
  /**
   * For input without real pressure (mouse, finger): fake it from speed,
   * faster = thinner. Off: such input draws at full pressure.
   */
  pressureFromSpeed: boolean;
  /** sRGB, 0..1 per channel. */
  color: [number, number, number];
  tip: BrushTip;
}

export const DEFAULT_BRUSH: BrushSettings = {
  diameter: 24,
  opacity: 1,
  spacing: 0.15,
  pressureCurve: 'linear',
  pressureAffectsSize: true,
  pressureAffectsOpacity: true,
  minSizeFraction: 0.05,
  minOpacityFraction: 0.15,
  fullOpacityPressure: 0.2, // a light Pencil press is already fully opaque
  smoothing: 0.15,
  pressureFromSpeed: false,
  color: [0.08, 0.08, 0.1],
  tip: ROUND_TIP,
};
