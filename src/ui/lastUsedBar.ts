import eraserIcon from '../assets/icons/drawing/eraser.png';
import { BRUSH_PRESETS } from '../brush/brushPresets';
import type { LastBrush } from '../storage/format';
import { BRUSH_ICONS } from './brushMenu';
import { icon } from './iconButton';

/**
 * The bar at the bottom while a past version is shown: the tool last used
 * to paint in it, e.g. "Last used | 🖋 Ink pen, 24px" (Figma node 88:2105).
 * Hidden for versions made before the tool was recorded.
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

  /** Show `brush` (null: hide the bar). */
  show(brush: LastBrush | null): void {
    this.element.hidden = brush === null;
    if (!brush) return;
    const { src, label } = describe(brush);
    this.tool.replaceChildren(icon(src, 24), Object.assign(document.createElement('span'), { textContent: label }));
  }
}

function describe(brush: LastBrush): { src: string; label: string } {
  const size = brush.size !== undefined ? `, ${brush.size}px` : '';
  if (brush.tool === 'fill') return { src: BRUSH_ICONS.bucket, label: 'Paint bucket' };
  if (brush.tool === 'eraser') return { src: eraserIcon, label: `Eraser${size}` };
  const id = brush.brushId ?? 'ink';
  return { src: BRUSH_ICONS[id], label: `${BRUSH_PRESETS[id].name}${size}` };
}
