import type { BrushTip } from '../brush/brushSettings';
import type { Size } from './renderCore';
import type { Rect } from '../workspace/coords';
import type { Dab, MergeJob, Rgba8, StrokeStyle } from './renderer';
import type { Affine } from '../document/inheritedBlock';
import type { ResampleJob } from '../document/layerTransform';
import type { TileKey, TileSlot } from '../document/tiles';

/**
 * The ordered GPU operations on layer tiles queued since the last frame,
 * the current prediction and pending readbacks. Drained once per frame.
 *
 * Queued ops name tiles by id; RenderCore turns them into the same ops on
 * GPU slots (adding evictions and reload uploads) before a backend runs them.
 */

/** Copy a region between tile slots (tile-local pixels). */
export interface TileCopy {
  src: TileSlot;
  sx: number;
  sy: number;
  dst: TileSlot;
  dx: number;
  dy: number;
  width: number;
  height: number;
}

/** Dabs stamped with one brush tip (the tip goes into each dab's instance data). */
export interface DabBatch {
  dabs: Dab[];
  tip: BrushTip;
}

export type FrameOp =
  | { kind: 'clearMask' }
  | ({ kind: 'dabs' } & DabBatch)
  /** Write a CPU-made coverage mask (one byte per pixel, `rect` canvas px) into the stroke mask: the paint bucket. */
  | { kind: 'mask'; rect: Rect; mask: Uint8Array }
  | { kind: 'merge'; jobs: MergeJob[]; style: StrokeStyle; canvas: Size }
  /** Zero `zero` slots, then run `copies` in order (resizing a canvas). */
  | { kind: 'copies'; zero: TileSlot[]; copies: TileCopy[] }
  /**
   * Write each job's `dst` tile with the layer resampled through `toSource`
   * (Transform, Refit, Flip; see document/layerTransform). `lookup` maps an
   * old tile key to its slot + 1 (0 = no tile); it is filled at slot level.
   */
  | { kind: 'resample'; jobs: ResampleJob[]; toSource: Affine; canvas: Size; lookup: Uint32Array | null }
  /** Read a slot's pixels back before it is reused (slot level only). */
  | { kind: 'evict'; slot: TileSlot; done: (rgba: Uint8Array) => void }
  /** Write reloaded pixels into a slot (slot level only). */
  | { kind: 'upload'; slot: TileSlot; rgba: Uint8Array };

export type Readback =
  | { kind: 'screenPixel'; x: number; y: number; resolve: (rgba: Rgba8) => void }
  | { kind: 'empty'; slots: TileSlot[]; resolve: (empty: boolean[]) => void }
  | { kind: 'thumbnail'; tiles: [TileKey, TileSlot][]; resolve: (pixels: Uint8Array) => void }
  /** Raw RGBA of whole tiles in a pool's pages (layer tiles for saving; composite tiles for previews and export). */
  | { kind: 'tiles'; pool: TilePool; slots: TileSlot[]; resolve: (rgba: Uint8Array[]) => void };

/** The GPU tile pools: layer tiles, and the composite cache's full-resolution and preview pages. */
export type TilePool = 'layer' | 'level0' | 'preview';

export class FrameQueue {
  private ops: FrameOp[] = [];
  private readbacks: Readback[] = [];
  private prediction: DabBatch | null = null;
  private predictionChanged = false;

  get currentPrediction(): readonly Dab[] {
    return this.prediction?.dabs ?? [];
  }

  clearMask(): void {
    this.ops.push({ kind: 'clearMask' });
  }

  addDabs(dabs: readonly Dab[], tip: BrushTip): void {
    if (dabs.length === 0) return;
    const last = this.ops[this.ops.length - 1];
    if (last?.kind === 'dabs' && last.tip === tip) last.dabs.push(...dabs);
    else this.ops.push({ kind: 'dabs', dabs: [...dabs], tip });
  }

  setPrediction(dabs: readonly Dab[], tip: BrushTip): void {
    if (dabs.length === 0 && this.currentPrediction.length === 0) return;
    this.prediction = { dabs: [...dabs], tip };
    this.predictionChanged = true;
  }

  push(op: FrameOp): void {
    this.ops.push(op);
  }

  addReadback(readback: Readback): void {
    this.readbacks.push(readback);
  }

  drain(): { ops: FrameOp[]; prediction: DabBatch | null; readbacks: Readback[] } {
    const frame = { ops: this.ops, prediction: this.predictionChanged ? this.prediction : null, readbacks: this.readbacks };
    this.ops = [];
    this.readbacks = [];
    this.predictionChanged = false;
    return frame;
  }
}

/**
 * Floats per dab in instance buffers: x, y, radius, opacity · tip hardness,
 * grain, grain scale, roundness · nib angle's cos and sin, 0, 0.
 */
export const DAB_FLOATS = 12;

export function packDabs({ dabs, tip }: DabBatch, target: Float32Array, offsetDabs: number): void {
  let i = offsetDabs * DAB_FLOATS;
  for (const d of dabs) {
    target[i++] = d.x;
    target[i++] = d.y;
    target[i++] = d.radius;
    target[i++] = d.opacity;
    target[i++] = tip.hardness;
    target[i++] = tip.grain;
    target[i++] = tip.grainScale;
    target[i++] = tip.roundness;
    target[i++] = Math.cos(tip.angle);
    target[i++] = Math.sin(tip.angle);
    target[i++] = 0;
    target[i++] = 0;
  }
}

/** Grow-only Float32Array scratch buffer. */
export function ensureCapacity(buffer: Float32Array<ArrayBuffer>, floats: number): Float32Array<ArrayBuffer> {
  if (buffer.length >= floats) return buffer;
  return new Float32Array(2 ** Math.ceil(Math.log2(Math.max(16, floats))));
}
