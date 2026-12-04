import type { PenSample } from '../input/penSample';
import type { BrushSettings } from './brushSettings';
import { tipCoverage } from './brushTip';
import type { Dab } from './dabs';
import { StrokeEngine } from './strokeEngine';

/**
 * The stroke previews in the Brushes menu: a squiggle drawn through the real
 * stroke engine (so spacing, pressure and spray dots are what the brush
 * really does) and rasterised with the same tip formula as the GPU, as
 * coverage of one colour.
 */

/** A pen sample on the preview squiggle; pressure swells in the middle and tapers at both ends. */
function squiggleSample(t: number, width: number, height: number): PenSample {
  const margin = 6; // room for the stroke's ends
  const amplitude = (height - 18) / 2; // room for the stroke's width
  return {
    x: margin + t * (width - 2 * margin),
    y: height / 2 + Math.sin(t * Math.PI * 3) * amplitude,
    pressure: 0.25 + 0.75 * Math.sin(t * Math.PI),
    hasRealPressure: true,
    tiltX: 0,
    tiltY: 0,
    altitudeAngle: null,
    azimuthAngle: null,
    twist: 0,
    tangentialPressure: 0,
    timeStamp: t * 600,
    kind: 'pen',
    isEraser: false,
    isPredicted: false,
  };
}

/** The dabs of the squiggle across a `width` × `height` area (canvas px) with this brush. */
export function previewDabs(brush: BrushSettings, width: number, height: number): Dab[] {
  const engine = new StrokeEngine(brush);
  const steps = 60;
  const dabs = engine.begin(squiggleSample(0, width, height), brush);
  for (let i = 1; i <= steps; i++) dabs.push(...engine.add([squiggleSample(i / steps, width, height)]));
  dabs.push(...engine.end());
  return dabs;
}

/**
 * Coverage 0..1 per device pixel of `dabs` (canvas px; `scale` device px per
 * canvas px), combined like the GPU's stroke mask: the maximum, no build-up.
 */
export function rasterizeDabs(dabs: readonly Dab[], brush: BrushSettings, widthPx: number, heightPx: number, scale: number): Float32Array {
  const coverage = new Float32Array(widthPx * heightPx);
  for (const d of dabs) {
    const reach = (d.radius + 1) * scale;
    const x0 = Math.max(0, Math.floor(d.x * scale - reach));
    const x1 = Math.min(widthPx - 1, Math.ceil(d.x * scale + reach));
    const y0 = Math.max(0, Math.floor(d.y * scale - reach));
    const y1 = Math.min(heightPx - 1, Math.ceil(d.y * scale + reach));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        // The pixel centre, in canvas px.
        const cx = (px + 0.5) / scale;
        const cy = (py + 0.5) / scale;
        const c = tipCoverage(brush.tip, cx - d.x, cy - d.y, d.radius, d.opacity, cx, cy);
        const i = py * widthPx + px;
        if (c > coverage[i]!) coverage[i] = c;
      }
    }
  }
  return coverage;
}

/**
 * Draw the preview into `canvas` (sized here: `width` × `height` CSS px at
 * the device pixel ratio) in `color`, at the brush's opacity. The brush is
 * drawn at `diameter` instead of its own size, so every brush fits the card.
 */
export function drawBrushPreview(canvas: HTMLCanvasElement, brush: BrushSettings, diameter: number, width: number, height: number, color: string): void {
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  // A miniature of the brush: its grain shrinks with it, or a big brush's grain would look blurry.
  const shrink = Math.min(1, diameter / brush.diameter);
  const sized = { ...brush, diameter, smoothing: 0, tip: { ...brush.tip, grainScale: Math.max(0.75, brush.tip.grainScale * shrink) } };
  const coverage = rasterizeDabs(previewDabs(sized, width, height), sized, canvas.width, canvas.height, scale);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < coverage.length; i++) image.data[i * 4 + 3] = Math.round(coverage[i]! * brush.opacity * 255);
  ctx.putImageData(image, 0, 0);
  // Colour the coverage: keep the alpha, paint the colour over it.
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}
