import addIcon from '../assets/icons/drawing/add.png';
import dragIcon from '../assets/icons/drawing/drag.png';
import type { BlendMode } from '../document/blend';
import type { Editor } from '../document/editor';
import { createEffect, type EffectKind } from '../document/effects';
import type { Affine } from '../document/inheritedBlock';
import { flipAffine } from '../document/layerTransform';
import type { LayerId, RasterLayer } from '../document/paintDocument';
import { hexToRgb, rgbToHex } from './color';
import { BlockSection, type BlockSectionActions } from './blockSection';
import { showFill, visibilityCheckbox } from './formRows';
import { icon } from './iconButton';
import { askForName } from './renameDialog';
import type { Thumbnails } from './thumbnails';

export interface LayerActions {
  /** Move a layer's pixels by `m` (canvas px → canvas px) as one undo step. */
  placeLayer(id: LayerId, m: Affine, label: string): void;
  /** Scale and centre the layer's content to fit the canvas (asynchronous: reads the pixels first). */
  refitLayer(id: LayerId): void;
  /** Start transforming the layer on the canvas, or finish (Done) if it already is. */
  toggleTransform(id: LayerId): void;
  /** The layer being transformed on the canvas, if any. */
  transformingLayer(): LayerId | null;
}

const BLEND_MODES: { mode: BlendMode; label: string }[] = [
  { mode: 'normal', label: 'Normal' },
  { mode: 'multiply', label: 'Multiply' },
];

const EFFECTS: { kind: EffectKind | 'none'; label: string }[] = [
  { kind: 'none', label: 'None' },
  { kind: 'grayscale', label: 'Grayscale' },
  { kind: 'invert', label: 'Invert' },
  { kind: 'posterize', label: 'Posterize' },
];

/**
 * Layers panel (Figma "drawing page (layers menu)"): a card per layer with a
 * drag handle, thumbnail, name and visibility checkbox; the active layer's
 * card is blue, and tapping it shows or hides its opacity, blend mode and
 * layer actions. The list is shown top layer first (like every paint app),
 * while the document stores layers bottom first.
 *
 * Rows are rebuilt only when the list itself changes (order, names,
 * visibility, active layer). Property changes such as opacity update the
 * existing controls, so a slider being dragged is never replaced mid-drag.
 */
export class LayersPanel {
  readonly element: HTMLElement;
  private readonly list: HTMLOListElement;
  private readonly addButton: HTMLButtonElement;
  private readonly paperInput: HTMLInputElement;
  private readonly paperEye: HTMLButtonElement;
  private signature = '';
  private opacitySlider: HTMLInputElement | null = null;
  private opacityOutput: HTMLOutputElement | null = null;
  private blendSelect: HTMLSelectElement | null = null;
  private effectSelect: HTMLSelectElement | null = null;
  private levelsInput: HTMLInputElement | null = null;
  private transformButton: HTMLButtonElement | null = null;
  private opacityDrag = 0;
  /** Whether the active layer's card shows its details; tapping the active card toggles it. */
  private expanded = true;
  /** The inherited block's row, always last in the list (the block is drawn below every layer). */
  private readonly block: BlockSection;

  /** The canvas being edited; set by `update()`. */
  private editor: Editor | null = null;

  /** `activeEditor` gives the active canvas's editor (null when no canvas is selected). */
  constructor(
    private readonly activeEditor: () => Editor | null,
    private readonly thumbnails: Thumbnails,
    blockActions: BlockSectionActions,
    private readonly layerActions: LayerActions,
  ) {
    this.block = new BlockSection(thumbnails, blockActions);
    this.element = document.createElement('aside');
    this.element.className = 'layers panel menu';

    const header = document.createElement('header');
    const title = document.createElement('h2');
    title.textContent = 'Layers';
    this.addButton = button('', () => this.editor?.addLayer(), 'Add layer (⇧N)');
    this.addButton.className = 'layers-add';
    this.addButton.append(icon(addIcon, 24));
    header.append(title, this.addButton);

    this.list = document.createElement('ol');

    const paperRow = document.createElement('div');
    paperRow.className = 'paper-row';
    this.paperInput = document.createElement('input');
    this.paperInput.type = 'color';
    this.paperInput.setAttribute('aria-label', 'Background colour');
    this.paperInput.addEventListener('change', () => this.editor?.setPaper(hexToRgb(this.paperInput.value)));
    // Hidden background: the canvas is transparent, and canvases inheriting it see only the strokes.
    this.paperEye = button('●', () => {
      if (this.editor) this.editor.setPaperVisible(!this.editor.doc.paperVisible);
    }, 'Hide background');
    this.paperEye.classList.add('eye');
    paperRow.append(Object.assign(document.createElement('span'), { textContent: 'Background' }), this.paperInput, this.paperEye);

    this.element.append(header, this.list, paperRow);
    this.update();
  }

  get visible(): boolean {
    return !this.element.hidden;
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
  }

  update(): void {
    const editor = this.activeEditor();
    this.editor = editor;
    this.element.classList.toggle('no-canvas', editor === null);
    if (!editor) {
      this.signature = '';
      this.list.replaceChildren();
      this.addButton.disabled = true;
      return;
    }
    const doc = editor.doc;
    const signature = JSON.stringify([
      doc.id,
      editor.activeLayerId,
      this.expanded,
      doc.layers.map((l) => [l.id, l.name, l.visible]),
      editor.activeLayer.effect?.kind ?? 'none', // posterize adds a Levels field
    ]);
    if (signature !== this.signature) {
      this.signature = signature;
      this.rebuild();
    }
    if (this.list.lastElementChild !== this.block.element) this.list.append(this.block.element);
    this.block.update(editor);
    const active = editor.activeLayer;
    if (this.opacitySlider && document.activeElement !== this.opacitySlider) {
      this.opacitySlider.value = String(active.opacity);
    }
    if (this.opacitySlider) showFill(this.opacitySlider);
    if (this.opacityOutput) this.opacityOutput.textContent = `${Math.round(active.opacity * 100)}%`;
    if (this.blendSelect) this.blendSelect.value = active.blendMode;
    if (this.effectSelect) this.effectSelect.value = active.effect?.kind ?? 'none';
    if (this.transformButton) {
      const on = this.layerActions.transformingLayer() === active.id;
      this.transformButton.textContent = on ? 'Done' : 'Transform';
      this.transformButton.classList.toggle('active', on);
    }
    if (this.levelsInput && document.activeElement !== this.levelsInput && active.effect?.kind === 'posterize') {
      this.levelsInput.value = String(active.effect.levels);
    }
    this.addButton.disabled = !editor.canAddLayer;
    this.paperInput.value = rgbToHex(doc.paper);
    this.paperEye.textContent = doc.paperVisible ? '●' : '○';
    this.paperEye.title = doc.paperVisible ? 'Hide background' : 'Show background';
    this.paperEye.setAttribute('aria-label', this.paperEye.title);
    this.paperInput.disabled = !doc.paperVisible;
  }

  private rebuild(): void {
    const layers = [...this.editor!.doc.layers].reverse();
    this.opacitySlider = this.opacityOutput = this.blendSelect = this.effectSelect = this.levelsInput = this.transformButton = null;
    this.list.replaceChildren(...layers.map((layer) => this.row(layer)));
  }

  private row(layer: RasterLayer): HTMLLIElement {
    const editor = this.editor!;
    const isActive = layer.id === editor.activeLayerId;
    const li = document.createElement('li');
    li.className = 'layer-row';
    li.classList.toggle('active', isActive);
    li.classList.toggle('hidden-layer', !layer.visible);
    li.dataset.layerId = layer.id;

    const main = document.createElement('div');
    main.className = 'layer-main';
    const handle = document.createElement('span');
    handle.className = 'drag-handle';
    handle.title = 'Drag to reorder';
    handle.append(icon(dragIcon, 24));
    this.makeDraggable(handle, li, layer.id);
    const name = document.createElement('span');
    name.className = 'layer-name';
    name.textContent = layer.name;
    name.addEventListener('dblclick', () => this.rename(layer.id));
    const visible = visibilityCheckbox(layer.visible, (v) => editor.setLayerProps(layer.id, { visible: v }));

    main.append(handle, this.thumbnails.canvasFor(layer.id), name, visible);
    main.addEventListener('click', (e) => {
      if (handle.contains(e.target as Node) || visible.contains(e.target as Node)) return;
      if (isActive) {
        this.expanded = !this.expanded;
        this.update();
      } else {
        this.expanded = true; // a newly chosen layer opens
        editor.setActiveLayer(layer.id);
      }
    });
    main.setAttribute('aria-expanded', String(isActive && this.expanded));
    li.append(main);
    if (isActive && this.expanded) li.append(this.details(layer));
    return li;
  }

  /**
   * Controls for the active layer, top to bottom as in the Figma card
   * ("layer card expanded"): opacity, layer actions, placement, blend, effects.
   */
  private details(layer: RasterLayer): HTMLElement {
    const editor = this.editor!;
    const box = document.createElement('div');
    box.className = 'layer-details layer-props';

    const opacity = document.createElement('input');
    Object.assign(opacity, { type: 'range', min: '0', max: '1', step: '0.01', value: String(layer.opacity) });
    opacity.className = 'fill-slider layer-opacity';
    opacity.setAttribute('aria-label', 'Opacity');
    showFill(opacity);
    const output = document.createElement('output');
    // One slider drag = one undo step: all input events share a merge key until 'change'.
    opacity.addEventListener('input', () => {
      showFill(opacity);
      editor.setLayerProps(layer.id, { opacity: Number(opacity.value) }, `opacity-${layer.id}-${this.opacityDrag}`);
    });
    opacity.addEventListener('change', () => this.opacityDrag++);
    const opacityLabel = document.createElement('div');
    opacityLabel.className = 'layer-label';
    opacityLabel.append(Object.assign(document.createElement('span'), { textContent: 'Opacity' }), output);

    const blend = document.createElement('select');
    blend.className = 'layer-select';
    blend.setAttribute('aria-label', 'Blend');
    for (const { mode, label } of BLEND_MODES) blend.append(new Option(label, mode, false, mode === layer.blendMode));
    blend.addEventListener('change', () => editor.setLayerProps(layer.id, { blendMode: blend.value as BlendMode }));

    const actions = buttonGrid(
      button('Rename', () => this.rename(layer.id), 'Rename layer'),
      button('Duplicate', () => editor.duplicateLayer(layer.id), 'Duplicate layer'),
      button('Clear', () => editor.clearLayer(layer.id), 'Clear layer'),
      button('Delete', () => editor.deleteLayer(layer.id), 'Delete layer'),
    );

    // Placement changes the layer's pixels (a destructive transform: see document/layerTransform).
    const flip = (axis: 'x' | 'y'): void =>
      this.layerActions.placeLayer(layer.id, flipAffine(axis, editor.doc), axis === 'x' ? 'Flip layer horizontally' : 'Flip layer vertically');
    const transform = button('Transform', () => this.layerActions.toggleTransform(layer.id), 'Move, scale and rotate the layer on the canvas');
    const refit = button('Refit', () => this.layerActions.refitLayer(layer.id), 'Fit the layer’s content inside the canvas');
    this.transformButton = transform;
    const placement = buttonGrid(
      transform,
      refit,
      button('Flip X', () => flip('x'), 'Flip the layer horizontally'),
      button('Flip Y', () => flip('y'), 'Flip the layer vertically'),
    );

    // One effect per layer, applied when compositing (the pixels are unchanged).
    const effect = document.createElement('select');
    effect.className = 'layer-select';
    effect.setAttribute('aria-label', 'Effects');
    for (const { kind, label } of EFFECTS) effect.append(new Option(label, kind, false, kind === (layer.effect?.kind ?? 'none')));
    effect.addEventListener('change', () => {
      const kind = effect.value as EffectKind | 'none';
      editor.setLayerProps(layer.id, { effect: kind === 'none' ? null : createEffect(kind) });
    });
    const levels = layer.effect?.kind === 'posterize' ? this.levelsField(layer.id) : null;

    this.opacitySlider = opacity;
    this.opacityOutput = output;
    this.blendSelect = blend;
    this.effectSelect = effect;
    this.levelsInput = levels?.querySelector('input') ?? null;
    box.append(
      opacityLabel,
      opacity,
      actions,
      label('Placement'),
      placement,
      label('Blend'),
      blend,
      label('Effects'),
      effect,
      ...(levels ? [levels] : []),
    );
    return box;
  }

  /** Posterize's number of levels (2–32); commits on Enter or leaving the field: one undo step. */
  private levelsField(id: LayerId): HTMLElement {
    const input = Object.assign(document.createElement('input'), { type: 'number', min: '2', max: '32', step: '1' });
    input.setAttribute('aria-label', 'Posterize levels');
    input.addEventListener('change', () => {
      const v = Math.round(Number(input.value));
      if (input.value === '' || !Number.isFinite(v)) return;
      this.editor?.setLayerProps(id, { effect: { kind: 'posterize', levels: Math.min(32, Math.max(2, v)) } });
    });
    const row = document.createElement('label');
    row.className = 'layer-label layer-levels';
    row.append(Object.assign(document.createElement('span'), { textContent: 'Levels' }), input);
    return row;
  }

  private rename(id: LayerId): void {
    const editor = this.editor;
    if (!editor) return;
    void askForName({ title: 'Rename layer', label: 'Layer name', name: editor.doc.layer(id).name }).then((name) => {
      if (name !== null && editor.doc.hasLayer(id)) editor.renameLayer(id, name);
    });
  }

  /** Drag a row by its handle; dropping moves the layer to the row it was dropped on. */
  private makeDraggable(handle: HTMLElement, row: HTMLElement, id: LayerId): void {
    let startY = 0;
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      startY = e.clientY;
      row.classList.add('dragging');
    });
    handle.addEventListener('pointermove', (e) => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      row.style.transform = `translateY(${e.clientY - startY}px)`;
    });
    const finish = (e: PointerEvent): void => {
      if (!handle.hasPointerCapture(e.pointerId)) return;
      handle.releasePointerCapture(e.pointerId);
      row.classList.remove('dragging');
      row.style.transform = '';
      // New list position = how many of the other rows are above the pointer.
      // The list shows the top layer first, so convert back to a document index.
      const others = ([...this.list.children] as HTMLElement[]).filter((r) => r !== row);
      const listIndex = others.filter((r) => {
        const rect = r.getBoundingClientRect();
        return rect.top + rect.height / 2 < e.clientY;
      }).length;
      this.editor?.moveLayer(id, this.editor.doc.layers.length - 1 - listIndex);
    };
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
  }
}

function label(text: string): HTMLElement {
  return Object.assign(document.createElement('div'), { className: 'layer-label', textContent: text });
}

/** Buttons in two equal columns (the card's layer actions and placement). */
function buttonGrid(...buttons: HTMLButtonElement[]): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'layer-actions';
  grid.append(...buttons);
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
