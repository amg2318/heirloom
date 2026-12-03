import bucketIcon from '../assets/icons/drawing/brushes/bucket.png';
import inkIcon from '../assets/icons/drawing/brushes/ink.png';
import markerIcon from '../assets/icons/drawing/brushes/marker.png';
import pastelIcon from '../assets/icons/drawing/brushes/pastel.png';
import pencilIcon from '../assets/icons/drawing/brushes/pencil.png';
import sprayIcon from '../assets/icons/drawing/brushes/spray.png';
import { drawBrushPreview } from '../brush/brushPreview';
import { BRUSH_IDS, BRUSH_PRESETS, type BrushId } from '../brush/brushPresets';
import { icon } from './iconButton';
import { Popover } from './formRows';

/** What a card picks: one of the brushes, or the paint bucket. */
export type BrushChoice = BrushId | 'bucket';

export const BRUSH_ICONS: Record<BrushChoice, string> = {
  pencil: pencilIcon,
  ink: inkIcon,
  pastel: pastelIcon,
  marker: markerIcon,
  spray: sprayIcon,
  bucket: bucketIcon,
};

/** Size each brush is drawn at in its preview, so every stroke fits the card. */
const PREVIEW_DIAMETER: Record<BrushId, number> = { pencil: 4, ink: 8, pastel: 14, marker: 16, spray: 16 };
/** The preview area: the design's 150 × 22 squiggle, plus room for the stroke's ends and width. */
const PREVIEW = { width: 162, height: 32 };

/**
 * The Brushes menu beside the rail (Figma "drawing page (brush menu)", node
 * 88:1472): one card per brush with its icon, name and a preview of the
 * stroke it really draws, and the paint bucket last.
 */
export class BrushMenu extends Popover {
  private readonly cards = new Map<BrushChoice, HTMLButtonElement>();
  private previewsDrawn = false;

  constructor(private readonly choose: (choice: BrushChoice) => void) {
    super('brush-menu');
    const title = Object.assign(document.createElement('h2'), { textContent: 'Brushes' });
    const header = document.createElement('header');
    header.append(title);
    const list = document.createElement('div');
    list.className = 'brush-cards';
    for (const id of BRUSH_IDS) list.append(this.card(id, BRUSH_PRESETS[id].name, this.previewCanvas()));
    list.append(this.card('bucket', 'Paint bucket', Object.assign(document.createElement('div'), { className: 'bucket-preview' })));
    this.element.append(header, list);
  }

  setVisible(visible: boolean): void {
    super.setVisible(visible);
    // Drawn the first time the menu opens (the CPU work isn't needed before).
    if (visible && !this.previewsDrawn) {
      this.previewsDrawn = true;
      for (const id of BRUSH_IDS) {
        const canvas = this.cards.get(id)!.querySelector('canvas')!;
        drawBrushPreview(canvas, { ...BRUSH_PRESETS[id].settings, color: [1, 1, 1] }, PREVIEW_DIAMETER[id], PREVIEW.width, PREVIEW.height, '#fff');
      }
    }
  }

  /** Highlight the chosen card. */
  update(choice: BrushChoice): void {
    for (const [id, card] of this.cards) {
      card.classList.toggle('active', id === choice);
      card.setAttribute('aria-pressed', String(id === choice));
    }
  }

  private card(id: BrushChoice, name: string, preview: HTMLElement): HTMLButtonElement {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'brush-card';
    card.setAttribute('aria-label', name);
    const label = Object.assign(document.createElement('span'), { textContent: name });
    card.append(icon(BRUSH_ICONS[id], 44), label, preview);
    card.addEventListener('click', () => this.choose(id));
    this.cards.set(id, card);
    return card;
  }

  private previewCanvas(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.className = 'brush-preview';
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  }
}
