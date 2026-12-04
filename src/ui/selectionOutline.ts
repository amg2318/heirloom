import type { OverlayRect } from '../render/renderer';
import type { Rect } from '../workspace/coords';
import { GPU_COLORS } from './designTokens';

const OUTLINE_DEVICE_PX = 2;
const ACCENT: [number, number, number, number] = [...GPU_COLORS.accent, 1]; // opaque
/** Thicker amber outline that briefly marks a canvas an undo or redo just changed. */
export const HIGHLIGHT = { devicePx: 5, color: [...GPU_COLORS.warning, 1] as [number, number, number, number] };

/**
 * Four thin rectangles just outside a canvas's edges, so the outline of the
 * selected canvas never covers its pixels. `canvasPxPerDevicePx` keeps the
 * line 2 device pixels wide at any zoom.
 */
export function selectionOutline(
  r: Rect,
  canvasPxPerDevicePx: number,
  style = { devicePx: OUTLINE_DEVICE_PX, color: ACCENT },
): OverlayRect[] {
  const w = style.devicePx * canvasPxPerDevicePx;
  const edge = (x: number, y: number, width: number, height: number): OverlayRect => ({
    rect: { x, y, width, height },
    color: style.color,
  });
  return [
    edge(r.x - w, r.y - w, r.width + 2 * w, w), // top
    edge(r.x - w, r.y + r.height, r.width + 2 * w, w), // bottom
    edge(r.x - w, r.y, w, r.height), // left
    edge(r.x + r.width, r.y, w, r.height), // right
  ];
}
