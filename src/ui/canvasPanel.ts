import addIcon from '../assets/icons/drawing/add.png';
import { MAX_CANVAS_SIZE } from '../config';
import type { Anchor } from '../document/retile';
import type { PaintDocument } from '../document/paintDocument';
import { CANVAS_PRESETS } from '../workspace/presets';
import { icon } from './iconButton';
import { askForName } from './renameDialog';

type Size = { width: number; height: number };

export interface CanvasPanelActions {
  create(size: Size): void;
  /** Select a canvas and bring it into view (tapping a row in the list). */
  show(canvasId: string): void;
  rename(canvasId: string, name: string): void;
  resize(canvasId: string, size: Size, anchor: Anchor): void;
  duplicate(canvasId: string): void;
  remove(canvasId: string): void;
  bringToFront(canvasId: string): void;
  /** Save the canvas as a PNG at full resolution (Phase 4). */
  exportPng(canvasId: string): void;
  fitAll(): void;
}

const CUSTOM = 'custom';

/**
 * The Canvases menu (Figma "drawing page (canvas menu)", node 88:539): one
 * card per canvas, front-most first. Tap a card to select the canvas and
 * bring it into view; the selected card is blue and opens (tap it again to
 * fold it) with Rename / Duplicate / To front / Delete, Export PNG, and a
 * resize (size preset or custom fields, anchor, Resize). The header's +
 * adds a blank canvas the size of the selected one.
 * Every change goes through the workspace, so it can be undone.
 */
export class CanvasPanel {
  readonly element = document.createElement('aside');
  private readonly list = document.createElement('ol');
  /** The selected canvas's controls, moved into its card on each rebuild. */
  private readonly details = document.createElement('div');
  private readonly resizeSize: SizePicker;
  private anchor: Anchor = { x: 0.5, y: 0.5 };
  private readonly anchorButtons: HTMLButtonElement[] = [];
  private signature = '';
  private selectedId: string | null = null;
  /** Whether the selected card is open. */
  private expanded = true;

  constructor(
    private readonly canvases: () => readonly PaintDocument[],
    private readonly activeId: () => string | null,
    private readonly actions: CanvasPanelActions,
  ) {
    this.element.className = 'canvases panel menu';
    this.element.hidden = true;

    const header = document.createElement('header');
    const fitAll = button('Fit all', actions.fitAll, 'Zoom to fit all canvases (⇧1)');
    fitAll.className = 'canvases-fit';
    const add = button('', () => this.addCanvas(), 'New canvas, the size of the selected one');
    add.className = 'layers-add';
    add.append(icon(addIcon, 24));
    const tools = document.createElement('div');
    tools.className = 'canvases-header-buttons';
    tools.append(fitAll, add);
    header.append(heading('Canvases'), tools);

    // The selected canvas's controls, top to bottom as in the Figma card ("canvas card expanded").
    const id = (): string | null => this.selectedId;
    this.resizeSize = new SizePicker({ width: 1, height: 1 });
    this.details.className = 'canvas-details';
    const exportPng = button('Export PNG', () => id() && actions.exportPng(id()!), 'Save this canvas as a PNG at full resolution, inherited content included');
    exportPng.classList.add('canvas-wide');
    const resize = button('Resize', () => {
      const canvasId = id();
      if (canvasId) actions.resize(canvasId, this.resizeSize.value(), this.anchor);
    }, 'Change the canvas size; the anchor stays in place');
    resize.classList.add('canvas-wide');
    const anchorRow = document.createElement('div');
    anchorRow.className = 'canvas-anchor';
    anchorRow.append(label('Anchor'), this.anchorGrid());
    this.details.append(
      buttonGrid(
        button('Rename', () => this.rename(), 'Rename canvas'),
        button('Duplicate', () => id() && actions.duplicate(id()!), 'Duplicate canvas'),
        button('To front', () => id() && actions.bringToFront(id()!), 'Bring to front'),
        button('Delete', () => id() && actions.remove(id()!), 'Delete canvas (undo brings it back)'),
      ),
      exportPng,
      label('Size'),
      this.resizeSize.element,
      anchorRow,
      resize,
    );

    this.element.append(header, this.list);
    this.update();
  }

  get visible(): boolean {
    return !this.element.hidden;
  }

  setVisible(visible: boolean): void {
    this.element.hidden = !visible;
    if (visible) this.update();
  }

  update(): void {
    if (this.element.hidden) return;
    const canvases = this.canvases();
    const activeId = this.activeId();
    const signature = JSON.stringify([activeId, this.expanded, canvases.map((c) => [c.id, c.name, c.width, c.height])]);
    if (signature === this.signature) return;
    this.signature = signature;

    const active = canvases.find((c) => c.id === activeId) ?? null;
    const changedSelection = active?.id !== this.selectedId;
    this.selectedId = active?.id ?? null;
    if (active && (changedSelection || !this.resizeSize.focused)) this.resizeSize.set(active);

    // Front-most canvas first, like a layer list.
    this.list.replaceChildren(...[...canvases].reverse().map((c) => this.card(c, c.id === activeId)));
  }

  private card(canvas: PaintDocument, active: boolean): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'canvas-row';
    li.classList.toggle('active', active);
    const main = document.createElement('div');
    main.className = 'canvas-main';
    main.textContent = canvas.name;
    main.title = `${canvas.width} × ${canvas.height}`;
    main.setAttribute('aria-expanded', String(active && this.expanded));
    main.addEventListener('click', () => {
      if (active) {
        this.expanded = !this.expanded;
        this.update();
      } else {
        this.expanded = true; // a newly chosen canvas opens
        this.actions.show(canvas.id);
      }
    });
    li.append(main);
    if (active && this.expanded) li.append(this.details);
    return li;
  }

  /** "+": a blank canvas the size of the selected one (or the first preset if none is selected). */
  private addCanvas(): void {
    const active = this.canvases().find((c) => c.id === this.activeId());
    const preset = CANVAS_PRESETS[0]!;
    this.expanded = true;
    this.actions.create(active ? { width: active.width, height: active.height } : { width: preset.width, height: preset.height });
  }

  private rename(): void {
    const canvas = this.canvases().find((c) => c.id === this.selectedId);
    if (!canvas) return;
    void askForName({ title: 'Rename canvas', label: 'Canvas name', name: canvas.name }).then((name) => {
      if (name !== null) this.actions.rename(canvas.id, name);
    });
  }

  /** A 3 × 3 grid of buttons choosing where the canvas stays put when resized. */
  private anchorGrid(): HTMLElement {
    const grid = document.createElement('div');
    grid.className = 'anchor-grid';
    const steps = [0, 0.5, 1] as const;
    for (const y of steps) {
      for (const x of steps) {
        const b = button('', () => {
          this.anchor = { x, y };
          this.anchorButtons.forEach((other) => other.classList.toggle('active', other === b));
        }, `Anchor ${['left', 'centre', 'right'][x * 2]} ${['top', 'middle', 'bottom'][y * 2]}`);
        b.classList.toggle('active', x === this.anchor.x && y === this.anchor.y);
        this.anchorButtons.push(b);
        grid.append(b);
      }
    }
    return grid;
  }
}

/** A preset menu plus width and height fields (the fields are used for "Custom"). */
class SizePicker {
  readonly element = document.createElement('div');
  private readonly preset = document.createElement('select');
  private readonly width = numberInput();
  private readonly height = numberInput();

  constructor(initial: Size) {
    this.element.className = 'size-picker';
    for (const p of CANVAS_PRESETS) {
      this.preset.append(new Option(`${p.name} — ${p.width} × ${p.height}`, p.name));
    }
    this.preset.append(new Option('Custom', CUSTOM));
    this.preset.addEventListener('change', () => {
      const p = CANVAS_PRESETS.find((p) => p.name === this.preset.value);
      if (p) this.setFields(p);
    });
    // Typing a size switches the menu to whichever preset matches, or Custom.
    const fieldsChanged = (): void => {
      this.preset.value = matchingPreset(this.value());
    };
    this.width.addEventListener('input', fieldsChanged);
    this.height.addEventListener('input', fieldsChanged);
    const fields = document.createElement('div');
    fields.className = 'size-fields';
    fields.append(this.width, Object.assign(document.createElement('span'), { textContent: 'X' }), this.height);
    this.element.append(this.preset, fields);
    this.set(initial);
  }

  get focused(): boolean {
    return this.element.contains(document.activeElement);
  }

  set(size: Size): void {
    this.setFields(size);
    this.preset.value = matchingPreset(size);
  }

  value(): Size {
    const clamp = (input: HTMLInputElement): number =>
      Math.max(1, Math.min(MAX_CANVAS_SIZE, Math.round(Number(input.value) || 1)));
    return { width: clamp(this.width), height: clamp(this.height) };
  }

  private setFields(size: Size): void {
    this.width.value = String(size.width);
    this.height.value = String(size.height);
  }
}

function matchingPreset(size: Size): string {
  return CANVAS_PRESETS.find((p) => p.width === size.width && p.height === size.height)?.name ?? CUSTOM;
}

// --- small DOM helpers ---------------------------------------------------------

function button(text: string, onClick: () => void, title: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.addEventListener('click', onClick);
  return b;
}

function heading(text: string, tag: 'h2' | 'h3' = 'h2'): HTMLElement {
  return Object.assign(document.createElement(tag), { textContent: text });
}

function label(text: string): HTMLElement {
  return Object.assign(document.createElement('div'), { className: 'canvas-field-label', textContent: text });
}

/** Buttons in two equal columns, like the layer card's actions. */
function buttonGrid(...buttons: HTMLButtonElement[]): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'layer-actions';
  grid.append(...buttons);
  return grid;
}

function numberInput(): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '1';
  input.max = String(MAX_CANVAS_SIZE);
  input.inputMode = 'numeric';
  return input;
}
