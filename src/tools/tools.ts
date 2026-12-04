import { DEFAULT_BRUSH, ROUND_TIP, type BrushSettings } from '../brush/brushSettings';
import { BRUSH_IDS, presetSettings, type BrushId } from '../brush/brushPresets';
import type { RGB } from '../document/blend';

/** 'fill' is the paint bucket: it fills with the brush colour at the selected brush's opacity. */
export type Tool = 'brush' | 'eraser' | 'eyedropper' | 'fill';

const MAX_RECENT_COLORS = 8;

/**
 * The current tool and each tool's settings. Every brush in the Brushes
 * menu and the eraser keep their own size/opacity (like most paint apps);
 * the colour is shared by all brushes.
 */
export class ToolState {
  current: Tool = 'brush';
  /** The tool to go back to after a one-off eyedropper pick. */
  private lastPaintingTool: Tool = 'brush';
  /** The brush chosen in the Brushes menu. */
  brushId: BrushId = 'ink';
  readonly brushes: Record<BrushId, BrushSettings> = presetSettings(DEFAULT_BRUSH.color);
  readonly eraser: BrushSettings = { ...DEFAULT_BRUSH, diameter: 48, color: [0, 0, 0], tip: ROUND_TIP };
  recentColors: RGB[] = [];
  private listeners: (() => void)[] = [];

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  /** The selected brush's settings. */
  get brush(): BrushSettings {
    return this.brushes[this.brushId];
  }

  /** Choose a brush in the Brushes menu (and the brush tool). */
  selectBrush(id: BrushId): void {
    this.brushId = id;
    this.current = 'brush';
    this.emit();
  }

  setTool(tool: Tool): void {
    if (tool === this.current) return;
    if (this.current !== 'eyedropper') this.lastPaintingTool = this.current;
    this.current = tool;
    this.emit();
  }

  /** After picking a colour with the eyedropper tool, return to the brush, eraser or bucket. */
  returnFromEyedropper(): void {
    if (this.current === 'eyedropper') this.setTool(this.lastPaintingTool);
  }

  /**
   * The painting tool in effect: the current tool, or, while the eyedropper
   * is selected, the tool it will return to. The brush panel shows this
   * tool's settings, so picking a colour never changes what the panel shows.
   * The bucket counts as the brush: it fills at the selected brush's opacity.
   */
  get paintingTool(): 'brush' | 'eraser' {
    const tool = this.current === 'eyedropper' ? this.lastPaintingTool : this.current;
    return tool === 'eraser' ? 'eraser' : 'brush';
  }

  /** The settings the size/opacity controls edit (see `paintingTool`). */
  get editableSettings(): BrushSettings {
    return this.paintingTool === 'eraser' ? this.eraser : this.brush;
  }

  setColor(color: RGB): void {
    for (const id of BRUSH_IDS) this.brushes[id].color = [...color];
    this.emit();
  }

  /** Remember a colour that was actually used (most recent first, no duplicates). */
  rememberColor(color: RGB): void {
    const same = (c: RGB): boolean => c.every((v, i) => Math.abs(v - color[i]!) < 1 / 512);
    this.recentColors = [[...color] as RGB, ...this.recentColors.filter((c) => !same(c))].slice(0, MAX_RECENT_COLORS);
    this.emit();
  }

  adjustSize(factor: number): void {
    const s = this.editableSettings;
    s.diameter = Math.round(Math.min(400, Math.max(1, s.diameter * factor)));
    this.emit();
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
