import { dragPlacement, frameCorners, rotateHandle, type BlockFrame, type Point, type TransformDrag } from '../document/blockTransform';
import { applyAffine, placementAffine, type Affine, type BlockPlacement } from '../document/inheritedBlock';
import { contentBounds, contentImage } from '../document/layerTransform';
import type { CanvasId, LayerId } from '../document/paintDocument';
import type { TileKey, TileId } from '../document/tiles';
import type { Renderer } from '../render/renderer';
import type { Workspace } from '../workspace/workspace';
import type { Rect } from '../workspace/coords';
import { docToScreen, screenToDoc, type ViewTransform } from '../viewport/viewport';

export interface LayerTransformHost {
  workspace: Workspace;
  renderer: Pick<Renderer, 'readLayerTiles'>;
  getView(): ViewTransform;
  requestFrame(): void;
  /** The mode turned on or off (the layer leaves or rejoins the composite; buttons relabel). */
  modeChanged(): void;
  /** Commit: move the layer's pixels by `m` as one undo step. */
  placeLayer(id: LayerId, m: Affine, label: string): void;
  /** Tell the person something (e.g. the layer is empty). */
  notify(message: string): void;
}

/** Handle targets: 44 pt. The rotate handle sits this far (CSS px) above the top edge. */
const TARGET_PX = 44;
const ROTATE_OFFSET_PX = 36;

interface Session {
  canvasId: CanvasId;
  layerId: LayerId;
  /** The layer's tiles when the mode started; if they change, the transform is cancelled. */
  tiles: [TileKey, TileId][];
  /** The painted content (canvas px): the frame the handles start on. */
  bounds: Rect;
  /** Where the content goes: the same fields as a block's placement, about the content's centre. */
  placement: BlockPlacement;
  /** The content as an image, shown transformed while the layer is out of the composite. */
  preview: HTMLCanvasElement;
}

/**
 * Layer-transform mode: move, scale, rotate and flip a layer on the canvas.
 *
 * Unlike the inherited block's transform mode, nothing is committed while
 * dragging. The layer's content is read back once, shown as a transformed
 * image (the layer itself is left out of the composite meanwhile), and Done
 * resamples the layer's pixels once (see document/layerTransform). Cancel
 * (or Escape) leaves the layer as it was.
 *
 * The preview shows the layer's opacity and blend mode, but is drawn above
 * the other layers and without its effect; the result after Done is exact.
 */
export class LayerTransformMode {
  /** The preview and handles, drawn over the canvases (below the panels). */
  readonly element = document.createElement('div');
  /** The Flip / Cancel / Done bar, above every panel (see BlockTransformMode.bar). */
  readonly bar = document.createElement('div');
  private session: Session | null = null;
  /** Reading the layer back before the mode starts. */
  private starting = false;
  private readonly body = document.createElement('div');
  private readonly corners = [0, 1, 2, 3].map(() => handle('corner', 'Drag to scale'));
  private readonly rotator = handle('rotate', 'Drag to rotate');
  private drag: (TransformDrag & { pointerId: number }) | null = null;

  constructor(private readonly host: LayerTransformHost) {
    this.element.className = 'block-transform layer-transform';
    this.element.hidden = true;
    this.body.className = 'block-transform-body';
    this.body.title = 'Drag to move';
    this.bar.className = 'block-transform-bar layer-transform-bar panel';
    this.bar.append(
      Object.assign(document.createElement('span'), { textContent: 'Transform layer' }),
      button('Fit', () => this.fit()),
      button('Flip H', () => this.flip('flipX')),
      button('Flip V', () => this.flip('flipY')),
      button('Cancel', () => this.stop()),
      button('Done', () => this.done()),
    );
    this.bar.hidden = true;
    this.element.append(this.body, ...this.corners, this.rotator);
    this.listen(this.body, 'move');
    for (const c of this.corners) this.listen(c, 'scale');
    this.listen(this.rotator, 'rotate');
    window.addEventListener('keydown', (e) => {
      if (!this.session) return;
      if (e.key === 'Escape') this.stop();
      else if (e.key === 'Enter') this.done();
    });
  }

  get active(): boolean {
    return this.session !== null || this.starting;
  }

  /** The layer being transformed, left out of the composite while its preview is shown. */
  get hiddenLayer(): { canvasId: CanvasId; layerId: LayerId } | null {
    return this.session && { canvasId: this.session.canvasId, layerId: this.session.layerId };
  }

  /** Start transforming `layerId`, or finish (Done) if it is already being transformed. */
  async toggle(canvasId: CanvasId, layerId: LayerId): Promise<void> {
    if (this.session?.layerId === layerId) this.done();
    else await this.start(canvasId, layerId);
  }

  async start(canvasId: CanvasId, layerId: LayerId): Promise<void> {
    if (this.starting) return;
    this.stop();
    const doc = this.host.workspace.canvas(canvasId);
    const tiles = [...doc.layer(layerId).tiles];
    this.starting = true;
    let pixels: (Uint8Array | null)[];
    try {
      pixels = await this.host.renderer.readLayerTiles(tiles.map(([, id]) => id));
    } finally {
      this.starting = false;
    }
    if (!this.unchanged(canvasId, layerId, tiles)) return; // edited while reading: tap Transform again
    const read = tiles.map(([key], i): [TileKey, Uint8Array | null] => [key, pixels[i] ?? null]);
    const bounds = contentBounds(read);
    if (!bounds) {
      this.host.notify('This layer is empty: there is nothing to transform.');
      return;
    }
    const preview = document.createElement('canvas');
    preview.className = 'layer-transform-preview';
    preview.width = bounds.width;
    preview.height = bounds.height;
    preview.getContext('2d')!.putImageData(new ImageData(contentImage(read, bounds), bounds.width, bounds.height), 0, 0);
    this.element.prepend(preview);
    const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    this.session = {
      canvasId,
      layerId,
      tiles,
      bounds,
      placement: { mode: 'custom', ...centre, scale: 1, rotation: 0, flipX: false, flipY: false },
      preview,
    };
    this.host.requestFrame();
    this.host.modeChanged();
  }

  /** Leave without changing the layer (Cancel). */
  stop(): void {
    const s = this.session;
    if (!s) return;
    s.preview.remove();
    this.session = null;
    this.drag = null;
    this.host.requestFrame();
    this.host.modeChanged();
  }

  /** Commit the transform (if it moved anything) and leave. */
  done(): void {
    const s = this.session;
    if (!s) return;
    const m = this.toNew(s);
    this.stop();
    const unchanged = m.a === 1 && m.b === 0 && m.c === 0 && m.d === 1 && m.e === 0 && m.f === 0;
    if (!unchanged) this.host.placeLayer(s.layerId, m, 'Transform layer');
  }

  /** Reposition the preview and handles; call once per frame. Cancels if the layer changed or went away. */
  update(view: ViewTransform): void {
    const s = this.session;
    if (s && !this.unchanged(s.canvasId, s.layerId, s.tiles)) this.stop();
    const session = this.session;
    this.element.hidden = !session;
    this.bar.hidden = !session;
    if (!session) return;
    const doc = this.host.workspace.canvas(session.canvasId);
    const layer = doc.layer(session.layerId);
    const screen = (p: Point): Point => docToScreen(view, { x: p.x + doc.x, y: p.y + doc.y });

    // The preview: image pixel (u, v) is canvas pixel bounds.xy + (u, v), moved by the pending transform.
    const m = this.toNew(session);
    const at = (u: number, v: number): Point => screen(applyAffine(m, session.bounds.x + u, session.bounds.y + v));
    const o = at(0, 0);
    const ux = at(1, 0);
    const vy = at(0, 1);
    Object.assign(session.preview.style, {
      transform: `matrix(${ux.x - o.x}, ${ux.y - o.y}, ${vy.x - o.x}, ${vy.y - o.y}, ${o.x}, ${o.y})`,
      opacity: String(layer.opacity),
      mixBlendMode: layer.blendMode === 'multiply' ? 'multiply' : 'normal',
    });

    const frame = this.frame(session);
    const c = screen(frame.centre);
    const w = 2 * frame.halfWidth * view.scale;
    const h = 2 * frame.halfHeight * view.scale;
    const degrees = ((frame.rotation + view.rotation) * 180) / Math.PI;
    Object.assign(this.body.style, {
      width: `${w}px`,
      height: `${h}px`,
      transform: `translate(${c.x}px, ${c.y}px) rotate(${degrees}deg) translate(${-w / 2}px, ${-h / 2}px)`,
    });
    frameCorners(frame).forEach((p, i) => place(this.corners[i]!, screen(p)));
    place(this.rotator, screen(rotateHandle(frame, ROTATE_OFFSET_PX / view.scale)));
  }

  /** Old canvas px → new canvas px for the pending placement. */
  private toNew(s: Session): Affine {
    return placementAffine(s.placement, { x: s.bounds.x + s.bounds.width / 2, y: s.bounds.y + s.bounds.height / 2 });
  }

  /** The content's outline where it is going (flips don't change it). */
  private frame(s: Session): BlockFrame {
    const p = s.placement;
    return { centre: { x: p.x, y: p.y }, halfWidth: (s.bounds.width * p.scale) / 2, halfHeight: (s.bounds.height * p.scale) / 2, rotation: p.rotation };
  }

  private unchanged(canvasId: CanvasId, layerId: LayerId, tiles: [TileKey, TileId][]): boolean {
    const ws = this.host.workspace;
    if (!ws.hasCanvas(canvasId) || ws.activeCanvasId !== canvasId) return false;
    const doc = ws.canvas(canvasId);
    if (!doc.hasLayer(layerId)) return false;
    const now = doc.layer(layerId).tiles;
    return now.size === tiles.length && tiles.every(([k, id]) => now.get(k) === id);
  }

  /** Scale the content to fit the canvas, centred and upright (like Refit, but still adjustable). */
  private fit(): void {
    const s = this.session;
    if (!s) return;
    const { width, height } = this.host.workspace.canvas(s.canvasId);
    const scale = Math.min(width / s.bounds.width, height / s.bounds.height);
    s.placement = { ...s.placement, x: width / 2, y: height / 2, scale, rotation: 0 };
    this.host.requestFrame();
  }

  private flip(axis: 'flipX' | 'flipY'): void {
    const s = this.session;
    if (!s) return;
    s.placement = { ...s.placement, [axis]: !s.placement[axis] };
    this.host.requestFrame();
  }

  private listen(el: HTMLElement, kind: TransformDrag['kind']): void {
    el.addEventListener('pointerdown', (e) => {
      const s = this.session;
      if (!s || this.drag || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      this.drag = { kind, start: this.canvasPoint(s, e), placement: s.placement, pointerId: e.pointerId };
    });
    el.addEventListener('pointermove', (e) => {
      const s = this.session;
      const drag = this.drag;
      if (!s || !drag || drag.pointerId !== e.pointerId) return;
      s.placement = { ...s.placement, ...dragPlacement(drag, this.canvasPoint(s, e)) };
      this.host.requestFrame();
    });
    const end = (e: PointerEvent): void => {
      if (this.drag?.pointerId === e.pointerId) this.drag = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  /** A pointer position in the canvas's pixels. */
  private canvasPoint(s: Session, e: PointerEvent): Point {
    const doc = this.host.workspace.canvas(s.canvasId);
    const p = screenToDoc(this.host.getView(), { x: e.clientX, y: e.clientY });
    return { x: p.x - doc.x, y: p.y - doc.y };
  }
}

function place(el: HTMLElement, p: Point): void {
  el.style.transform = `translate(${(p.x - TARGET_PX / 2).toFixed(1)}px, ${(p.y - TARGET_PX / 2).toFixed(1)}px)`;
}

function handle(kind: string, title: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = `block-transform-handle ${kind}`;
  el.title = title;
  el.setAttribute('aria-label', title);
  return el;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.addEventListener('click', onClick);
  return b;
}
