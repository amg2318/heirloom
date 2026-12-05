import { THUMBNAIL_SIZE } from '../config';
import type { Editor } from '../document/editor';
import { createEffect, DEFAULT_POSTERIZE_LEVELS, type Effect, type EffectKind } from '../document/effects';
import type { BlockBlendMode, InheritedBlock } from '../document/inheritedBlock';
import type { CanvasId, PaintDocument } from '../document/paintDocument';
import type { Workspace } from '../workspace/workspace';
import type { BlockTool } from './blockTransformMode';
import { EFFECT_OPTIONS, showFill, visibilityCheckbox } from './formRows';
import type { Thumbnails } from './thumbnails';

const BLOCK_BLEND_MODES: BlockBlendMode[] = ['normal', 'multiply', 'screen', 'overlay'];

export interface BlockSectionActions {
  /** Select a canvas and bring it into view ("Go to source"). */
  goToCanvas(id: CanvasId): void;
  /** Edit this canvas's block on the canvas with `tool` (or stop, if that tool is already on). */
  editBlock(id: CanvasId, tool: BlockTool): void;
  /** The on-canvas tool in use for this canvas's block, or null. */
  blockTool(id: CanvasId): BlockTool | null;
}

/**
 * The inherited block in the layers panel: a row at the bottom of the layer
 * list (below every layer, where the block is drawn) and, when the row is
 * open, the block's properties.
 *
 * Like the layer rows, the controls are rebuilt only when the structure
 * changes (source, state, which effects are on, the list of canvases);
 * values such as opacity and placement update the existing controls, so a
 * slider or field being used is never replaced.
 */
export class BlockSection {
  readonly element = document.createElement('li');
  private open = false;
  private signature = '';
  private editor: Editor | null = null;
  /** Value controls updated in place: key → control. */
  private fields = new Map<string, HTMLInputElement | HTMLSelectElement>();
  private summary: HTMLElement | null = null;
  private thumbnail = document.createElement('canvas');
  private opacityDrag = 0;

  constructor(
    private readonly thumbnails: Thumbnails,
    private readonly actions: BlockSectionActions,
  ) {
    this.element.className = 'layer-row block-row';
    this.thumbnail.width = this.thumbnail.height = THUMBNAIL_SIZE;
    this.thumbnail.className = 'thumbnail';
  }

  update(editor: Editor): void {
    this.editor = editor;
    const doc = editor.doc;
    const block = doc.inherited;
    const ws = editor.workspace;
    const signature = JSON.stringify([
      doc.id,
      this.open,
      block?.source,
      block?.visible,
      block?.effects.map((e) => e.kind),
      block?.crop !== undefined,
      ws.canvases.map((c) => [c.id, c.name]),
      block ? null : ws.graph().downstream(doc.id), // which canvases "Inherit from" offers
    ]);
    if (signature !== this.signature) {
      this.signature = signature;
      this.rebuild(editor);
    }
    if (block) this.refreshValues(block, ws);
    this.drawThumbnail(ws, block);
  }

  // --- building ------------------------------------------------------------------

  private rebuild(editor: Editor): void {
    this.fields.clear();
    const block = editor.doc.inherited;
    this.element.classList.toggle('active', this.open && block !== null);
    this.element.classList.toggle('hidden-layer', block !== null && !block.visible);
    if (!block) {
      this.element.replaceChildren(this.inheritFromRow(editor));
      return;
    }
    const main = document.createElement('div');
    main.className = 'layer-main';
    const text = document.createElement('div');
    text.className = 'layer-name';
    const title = document.createElement('div');
    title.textContent = 'Inherited block';
    this.summary = document.createElement('div');
    this.summary.className = 'block-summary';
    this.summary.hidden = this.open; // the open card shows the details instead (as in the Figma card)
    text.append(title, this.summary);
    const visible = visibilityCheckbox(block.visible, (v) => this.set({ visible: v }));
    main.append(this.thumbnail, text, visible);
    main.addEventListener('click', (e) => {
      if (visible.contains(e.target as Node)) return;
      this.open = !this.open;
      this.signature = '';
      this.update(editor);
    });
    this.element.replaceChildren(main);
    if (this.open) this.element.append(this.properties(editor, block));
  }

  /** No block yet: offer a source (the same as drawing an arrow). */
  private inheritFromRow(editor: Editor): HTMLElement {
    const row = document.createElement('label');
    row.className = 'row block-inherit';
    const select = this.sourceSelect(editor, null, 'Inherit from…');
    row.append(span('No inherited block'), select);
    return row;
  }

  /**
   * The block's controls, top to bottom as in the Figma card ("inherited block
   * expanded"): source, opacity, placement, crop, blend, effects, remove.
   * Laid out like the layer card, with the same classes.
   */
  private properties(editor: Editor, block: InheritedBlock): HTMLElement {
    const box = document.createElement('div');
    box.className = 'layer-details layer-props block-details';
    const id = editor.doc.id;
    const ws = editor.workspace;
    const source = block.source.kind === 'linked' ? block.source.canvasId : null;
    /** The block as it is now (handlers run later, after other edits). */
    const live = (): InheritedBlock => editor.doc.inherited ?? block;

    // Source: the canvas it comes from, and a button to go there
    const sourceSelect = this.sourceSelect(editor, source, block.source.kind === 'missing' ? 'Source deleted, relink' : 'Choose');
    sourceSelect.className = 'layer-select';
    sourceSelect.setAttribute('aria-label', 'Source');
    const jump = button('Jump', () => source && this.actions.goToCanvas(source), 'Go to the source canvas');
    jump.disabled = source === null;
    const sourceRow = document.createElement('div');
    sourceRow.className = 'block-source';
    sourceRow.append(sourceSelect, jump);

    // Opacity (one slider drag = one undo step)
    const opacity = this.input('opacity', 'range', { min: '0', max: '1', step: '0.01' });
    opacity.className = 'fill-slider layer-opacity';
    opacity.setAttribute('aria-label', 'Opacity');
    opacity.addEventListener('input', () => {
      showFill(opacity);
      this.set({ opacity: Number(opacity.value) }, `block-opacity-${id}-${this.opacityDrag}`);
    });
    opacity.addEventListener('change', () => this.opacityDrag++);
    const opacityOut = document.createElement('output');
    opacityOut.dataset.field = 'opacityText';
    const opacityLabel = label('Opacity');
    opacityLabel.append(opacityOut);

    // Placement
    const place = (changes: Parameters<Workspace['placeBlock']>[1]): void => ws.placeBlock(id, changes);
    const transform = button('Transform', () => this.actions.editBlock(id, 'transform'), 'Move, scale and rotate the block on the canvas');
    transform.dataset.field = 'transform';
    const flipX = button('Flip X', () => place({ flipX: !live().placement.flipX }), 'Flip the block horizontally');
    const flipY = button('Flip Y', () => place({ flipY: !live().placement.flipY }), 'Flip the block vertically');
    const placement = buttonGrid(
      transform,
      button('Refit', () => ws.refitBlock(id), 'Fit the block inside the canvas again'),
      flipX,
      flipY,
    );

    // Crop: on the canvas, by dragging the block's edges
    const crop = button('Crop', () => this.actions.editBlock(id, 'crop'), 'Crop the block on the canvas by dragging its edges');
    crop.dataset.field = 'crop';
    const resetCrop = button('Reset', () => ws.setBlock(id, { crop: undefined }, 'Crop inherited block'), 'Show the whole source again');
    resetCrop.disabled = block.crop === undefined;

    // Blend
    const blend = document.createElement('select');
    blend.className = 'layer-select';
    blend.setAttribute('aria-label', 'Blend');
    for (const mode of BLOCK_BLEND_MODES) blend.append(new Option(capitalise(mode), mode));
    blend.addEventListener('change', () => this.set({ blendMode: blend.value as BlockBlendMode }));
    this.fields.set('blendMode', blend);

    // Effects: one at a time, as on a layer
    const effect = document.createElement('select');
    effect.className = 'layer-select';
    effect.setAttribute('aria-label', 'Effects');
    for (const { kind, label } of EFFECT_OPTIONS) effect.append(new Option(label, kind));
    effect.addEventListener('change', () => {
      const kind = effect.value as EffectKind | 'none';
      this.set({ effects: kind === 'none' ? [] : [createEffect(kind)] }, null, 'Inherited block effects');
    });
    this.fields.set('effect', effect);
    const levels = block.effects.some((e) => e.kind === 'posterize') ? this.levelsRow(live) : null;

    const remove = button('Remove inherited block', () => {
      this.open = false;
      ws.removeBlock(id);
    }, 'Delete the block and all its settings');
    remove.classList.add('danger', 'block-remove');

    box.append(
      label('Source'),
      sourceRow,
      opacityLabel,
      opacity,
      label('Placement'),
      placement,
      label('Crop'),
      buttonGrid(crop, resetCrop),
      label('Blend'),
      blend,
      label('Effects'),
      effect,
      ...(levels ? [levels] : []),
      remove,
    );
    return box;
  }

  /** Posterize's number of levels (2–32); commits on Enter or leaving the field: one undo step. */
  private levelsRow(live: () => InheritedBlock): HTMLElement {
    const input = this.numberField('levels', (v) => {
      const n = Math.round(clamp(v, 2, 32));
      const effects = live().effects.map((e): Effect => (e.kind === 'posterize' ? { kind: 'posterize', levels: n } : e));
      this.set({ effects }, null, 'Inherited block effects');
    });
    Object.assign(input, { min: '2', max: '32', step: '1' });
    input.setAttribute('aria-label', 'Posterize levels');
    const row = label('Levels');
    row.classList.add('layer-levels');
    row.append(input);
    return row;
  }

  /** Canvases this one can inherit from; those that would make a cycle are disabled. */
  private sourceSelect(editor: Editor, current: CanvasId | null, placeholder: string): HTMLSelectElement {
    const ws = editor.workspace;
    const id = editor.doc.id;
    const select = document.createElement('select');
    if (current === null) select.append(new Option(placeholder, '', true, true));
    for (const c of ws.canvases) {
      if (c.id === id) continue;
      const option = new Option(c.name, c.id, false, c.id === current);
      option.disabled = !ws.canConnect(id, c.id);
      if (option.disabled) option.text += ' (would loop)';
      select.append(option);
    }
    select.addEventListener('change', () => {
      if (select.value) ws.connect(id, select.value);
    });
    return select;
  }

  // --- values ----------------------------------------------------------------------

  private refreshValues(block: InheritedBlock, ws: Workspace): void {
    if (this.summary) this.summary.textContent = summaryText(block, ws);
    const values: Record<string, string> = {
      opacity: String(block.opacity),
      blendMode: block.blendMode,
      effect: block.effects[0]?.kind ?? 'none',
      levels: String(block.effects.find((e) => e.kind === 'posterize')?.levels ?? DEFAULT_POSTERIZE_LEVELS),
    };
    for (const [key, field] of this.fields) {
      if (document.activeElement !== field && values[key] !== undefined) field.value = values[key];
    }
    const tool = this.editor ? this.actions.blockTool(this.editor.doc.id) : null;
    const transform = this.element.querySelector<HTMLButtonElement>('button[data-field="transform"]');
    if (transform) {
      transform.textContent = tool === 'transform' ? 'Done' : 'Transform';
      transform.classList.toggle('active', tool === 'transform');
    }
    const crop = this.element.querySelector<HTMLButtonElement>('button[data-field="crop"]');
    if (crop) {
      crop.textContent = tool === 'crop' ? 'Done' : 'Crop';
      crop.classList.toggle('active', tool === 'crop');
    }
    const out = this.element.querySelector<HTMLOutputElement>('output[data-field="opacityText"]');
    if (out) out.textContent = `${Math.round(block.opacity * 100)}%`;
    const opacity = this.fields.get('opacity');
    if (opacity instanceof HTMLInputElement) showFill(opacity);
  }

  /**
   * An approximate thumbnail: the source's layer thumbnails over its paper.
   * (It leaves out the source's own inherited block and this block's
   * effects; the canvas itself always shows the real result.)
   */
  private drawThumbnail(ws: Workspace, block: InheritedBlock | null): void {
    const ctx = this.thumbnail.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
    const sourceId = block?.source.kind === 'linked' ? block.source.canvasId : null;
    if (!sourceId || !ws.hasCanvas(sourceId)) return;
    const source: PaintDocument = ws.canvas(sourceId);
    if (source.paperVisible) {
      ctx.fillStyle = `rgb(${source.paper.map((c) => Math.round(c * 255)).join(',')})`;
      ctx.fillRect(0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
    }
    for (const layer of source.layers) {
      if (!layer.visible) continue;
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blendMode === 'multiply' ? 'multiply' : 'source-over';
      ctx.drawImage(this.thumbnails.canvasFor(layer.id), 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // --- helpers ---------------------------------------------------------------------

  private set(changes: Parameters<Workspace['setBlock']>[1], mergeKey: string | null = null, label?: string): void {
    const editor = this.editor;
    if (editor) editor.workspace.setBlock(editor.doc.id, changes, label, mergeKey);
  }

  private input(key: string, type: string, attrs: Record<string, string> = {}): HTMLInputElement {
    const input = Object.assign(document.createElement('input'), { type }, attrs);
    this.fields.set(key, input);
    return input;
  }

  /** A number field that commits on change (Enter or leaving it): one undo step. */
  private numberField(key: string, commit: (value: number) => void): HTMLInputElement {
    const input = this.input(key, 'number', { step: 'any' });
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (input.value !== '' && Number.isFinite(v)) commit(v);
    });
    return input;
  }
}

function summaryText(block: InheritedBlock, ws: Workspace): string {
  const s = block.source;
  const state =
    s.kind === 'linked' ? `from ${ws.hasCanvas(s.canvasId) ? ws.canvas(s.canvasId).name : '?'}` : s.kind === 'empty' ? 'empty (no source)' : 'source deleted';
  return `${state} · ${Math.round(block.opacity * 100)}% · ${block.blendMode}`;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function span(text: string): HTMLSpanElement {
  return Object.assign(document.createElement('span'), { textContent: text });
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function label(text: string): HTMLElement {
  const row = document.createElement('div');
  row.className = 'layer-label';
  row.append(span(text));
  return row;
}

/** Buttons in two equal columns, as on the layer card. */
function buttonGrid(...items: HTMLButtonElement[]): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'layer-actions';
  grid.append(...items);
  return grid;
}

function button(text: string, onClick: () => void, title: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.addEventListener('click', onClick);
  return b;
}
