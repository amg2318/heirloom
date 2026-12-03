import { ROUND_TIP } from '../brush/brushSettings';
import type { Editor } from '../document/editor';
import { floodFill, type LayerPixels } from '../document/floodFill';
import { tilesInRect, type TileKey } from '../document/tiles';
import type { Renderer, StrokeStyle } from '../render/renderer';
import type { ToolState } from '../tools/tools';

export interface FillEvents {
  /** True while a brush stroke is being drawn (its mask must not be overwritten). */
  strokeActive(): boolean;
  /** The fill could not be kept because the tile pool is full. */
  poolFull(): void;
  requestFrame(): void;
}

/**
 * The paint bucket: a tap fills the region of the active layer around it
 * with the brush colour, at the selected brush's opacity.
 *
 * The layer's tiles are read back from the GPU, the region is found on the
 * CPU (document/floodFill), and the result is committed exactly like a brush
 * stroke: its mask goes into the renderer's stroke mask, the editor records
 * one undo step and the renderer merges the mask into new tiles.
 */
export class FillController {
  private busy = false;

  constructor(
    private readonly renderer: Renderer,
    private readonly tools: ToolState,
    private readonly events: FillEvents,
  ) {}

  /** Fill on `editor`'s canvas at `point` (canvas px). One fill at a time. */
  async fill(editor: Editor, point: { x: number; y: number }): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.run(editor, point);
    } finally {
      this.busy = false;
    }
  }

  private async run(editor: Editor, point: { x: number; y: number }): Promise<void> {
    const doc = editor.doc;
    const layerId = editor.activeLayerId;
    const tiles = [...doc.layer(layerId).tiles];
    const read = await this.renderer.readLayerTiles(tiles.map(([, id]) => id));

    // Drop the fill if the layer changed while reading (or a stroke is being drawn now).
    const now = editor.workspace.hasCanvas(doc.id) && doc.hasLayer(layerId) ? doc.layer(layerId).tiles : null;
    const unchanged = now !== null && now.size === tiles.length && tiles.every(([k, id]) => now.get(k) === id);
    if (!unchanged || this.events.strokeActive()) return;

    const pixels: LayerPixels = new Map(tiles.map(([key], i): [TileKey, Uint8Array | null] => [key, read[i] ?? null]));
    const fill = floodFill(pixels, doc.width, doc.height, point);
    if (!fill) return;

    const brush = this.tools.brush;
    const style: StrokeStyle = { color: [...brush.color], opacity: brush.opacity, mode: 'paint' };
    const { rect } = fill;
    this.renderer.beginStroke(doc.id, ROUND_TIP);
    this.renderer.setStrokeMask(rect, fill.mask);
    const keys = tilesInRect(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
    const jobs = editor.commitStroke(layerId, keys, 'paint', 'Fill');
    if (jobs === null) {
      this.events.poolFull();
    } else {
      this.renderer.mergeStroke(doc.id, jobs, style);
      this.tools.rememberColor(style.color);
    }
    this.events.requestFrame();
  }
}
