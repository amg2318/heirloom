import calloutArrow from '../assets/icons/drawing/callout-arrow.svg';

/**
 * A vertical bar with a horizontal thumb, as in the drawing page's tool rail
 * (brush size and opacity). The top of the bar is the largest value.
 *
 * The slider works in a 0..1 position; `toValue` and `toPosition` map that to
 * the setting (e.g. a log scale for brush size). Drag anywhere on the bar, or
 * use the arrow keys when it has focus. While pressed, a callout beside the
 * bar shows the exact value (Figma "size callout", node 88:2237).
 */
export interface VerticalSliderOptions {
  label: string;
  /** Position 0..1 (bottom..top) → setting value. */
  toValue(position: number): number;
  /** Setting value → position 0..1. */
  toPosition(value: number): number;
  /** Text read out by screen readers and shown as the tooltip, e.g. "12px". */
  format(value: number): string;
  /** The callout's name for the value, e.g. "Brush size" (default: `label`). */
  calloutLabel?(): string;
  onInput(value: number): void;
}

/** The thumb stays this far from the bar's top and bottom ends (CSS px, from the design). */
const END_GAP = 11;
const THUMB_HEIGHT = 9;
const KEY_STEP = 0.05;

export class VerticalSlider {
  readonly element: HTMLElement;
  private readonly thumb: HTMLElement;
  private position = 0;
  private value = 0;
  /** Shown while the bar is pressed (null: not pressed). */
  private callout: HTMLElement | null = null;

  constructor(private readonly options: VerticalSliderOptions) {
    this.element = document.createElement('div');
    this.element.className = 'vertical-slider';
    this.element.tabIndex = 0;
    this.element.setAttribute('role', 'slider');
    this.element.setAttribute('aria-orientation', 'vertical');
    this.element.setAttribute('aria-label', options.label);
    this.thumb = document.createElement('div');
    this.thumb.className = 'vertical-slider-thumb';
    this.element.append(this.thumb);

    this.element.addEventListener('pointerdown', (e) => {
      this.element.setPointerCapture(e.pointerId);
      this.openCallout();
      this.dragTo(e.clientY);
    });
    // Fires after pointerup or pointercancel.
    this.element.addEventListener('lostpointercapture', () => this.closeCallout());
    this.element.addEventListener('pointermove', (e) => {
      if (this.element.hasPointerCapture(e.pointerId)) this.dragTo(e.clientY);
    });
    this.element.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowUp' ? KEY_STEP : e.key === 'ArrowDown' ? -KEY_STEP : 0;
      if (step === 0) return;
      e.preventDefault();
      this.userSet(this.position + step);
    });
  }

  /** Show `value` without reporting it (after the tool or the setting changed elsewhere). */
  setValue(value: number): void {
    this.show(clamp01(this.options.toPosition(value)), value);
  }

  private dragTo(clientY: number): void {
    const rect = this.element.getBoundingClientRect();
    const travel = rect.height - 2 * END_GAP - THUMB_HEIGHT;
    // The thumb's middle follows the finger.
    const fromTop = clientY - rect.top - END_GAP - THUMB_HEIGHT / 2;
    this.userSet(1 - fromTop / travel);
  }

  private userSet(position: number): void {
    const p = clamp01(position);
    const value = this.options.toValue(p);
    this.show(p, value);
    this.options.onInput(value);
  }

  private show(position: number, value: number): void {
    this.position = position;
    // `top` as a fraction of the travel, so the bar can be any height.
    this.thumb.style.top = `calc(${END_GAP}px + ${1 - position} * (100% - ${2 * END_GAP + THUMB_HEIGHT}px))`;
    const text = this.options.format(value);
    this.element.setAttribute('aria-valuenow', String(value));
    this.element.setAttribute('aria-valuetext', text);
    this.element.title = `${this.options.label}: ${text}`;
    this.value = value;
    this.updateCallout();
  }

  /**
   * The callout lives in the page body: the rail scrolls (overflow) and would
   * clip it. It sits right of the rail, its arrow level with the thumb.
   */
  private openCallout(): void {
    if (this.callout) return;
    const callout = document.createElement('div');
    callout.className = 'slider-callout';
    callout.setAttribute('aria-hidden', 'true'); // the slider's aria-valuetext already says it
    const arrow = Object.assign(document.createElement('img'), { src: calloutArrow, alt: '', draggable: false });
    arrow.className = 'slider-callout-arrow';
    callout.append(arrow, document.createElement('span'));
    document.body.append(callout);
    this.callout = callout;
    this.updateCallout();
  }

  private closeCallout(): void {
    this.callout?.remove();
    this.callout = null;
  }

  private updateCallout(): void {
    if (!this.callout) return;
    const name = this.options.calloutLabel?.() ?? this.options.label;
    this.callout.lastElementChild!.textContent = `${name}: ${this.options.format(this.value)}`;
    const rail = (this.element.parentElement ?? this.element).getBoundingClientRect();
    const thumb = this.thumb.getBoundingClientRect();
    this.callout.style.left = `${rail.right}px`;
    this.callout.style.top = `${thumb.top + thumb.height / 2}px`;
  }
}

/** Log scale between `min` and `max`, so small sizes get as much of the bar as large ones. */
export function logScale(min: number, max: number): { toValue(p: number): number; toPosition(v: number): number } {
  const ratio = Math.log(max / min);
  return {
    toValue: (p) => Math.round(min * Math.exp(clamp01(p) * ratio)),
    toPosition: (v) => Math.log(Math.max(min, v) / min) / ratio,
  };
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}
