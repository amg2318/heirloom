import eraserIcon from '../assets/icons/drawing/eraser.png';
import { BRUSH_PRESETS } from '../brush/brushPresets';
import type { LastBrush, VersionEntry } from '../storage/format';
import { BRUSH_ICONS } from './brushMenu';
import { icon } from './iconButton';

/**
 * The bar at the bottom while a past version is shown: the tool last used
 * to paint in it, e.g. "Last used | 🖋 Ink pen, 24px" (Figma node 88:2105).
 * Versions made before the tool was recorded say "Not recorded".
 */
export class LastUsedBar {
  readonly element = document.createElement('div');
  private readonly tool = document.createElement('span');

  constructor() {
    this.element.className = 'last-used-bar';
    this.element.hidden = true;
    const title = Object.assign(document.createElement('span'), { textContent: 'Last used' });
    const divider = document.createElement('div');
    divider.className = 'block-transform-divider';
    this.tool.className = 'last-used-tool';
    this.element.append(title, divider, this.tool);
  }

  /** Show the tool last used in `version` (null: hide the bar). */
  show(version: VersionEntry | null): void {
    this.element.hidden = version === null;
    if (!version) return;
    if (!version.lastBrush) {
      this.tool.replaceChildren(text('Not recorded'));
      return;
    }
    const { src, label } = describe(version.lastBrush);
    this.tool.replaceChildren(icon(src, 24), text(label));
  }
}

function describe(brush: LastBrush): { src: string; label: string } {
  const size = brush.size !== undefined ? `, ${brush.size}px` : '';
  if (brush.tool === 'fill') return { src: BRUSH_ICONS.bucket, label: 'Paint bucket' };
  if (brush.tool === 'eraser') return { src: eraserIcon, label: `Eraser${size}` };
  const id = brush.brushId ?? 'ink';
  return { src: BRUSH_ICONS[id], label: `${BRUSH_PRESETS[id].name}${size}` };
}

function text(content: string): HTMLSpanElement {
  return Object.assign(document.createElement('span'), { textContent: content });
}
