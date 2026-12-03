import { DEFAULT_BRUSH, type BrushSettings } from './brushSettings';

/** The brushes in the Brushes menu (Figma "drawing page (brush menu)"), in menu order. */
export const BRUSH_IDS = ['pencil', 'ink', 'pastel', 'marker', 'spray'] as const;
export type BrushId = (typeof BRUSH_IDS)[number];

export interface BrushPreset {
  name: string;
  /** Each brush's starting settings; size, opacity etc. are then remembered per brush. */
  settings: Omit<BrushSettings, 'color'>;
}

const base = { ...DEFAULT_BRUSH };

/**
 * The brushes, loosely after the ones in the earlier palette and timeline
 * prototypes. Textures come from the tip: hardness, a paper grain fixed to
 * the canvas (so going over an area again shows the same texture, like
 * pencil on paper), or scattered dots for spray.
 */
export const BRUSH_PRESETS: Record<BrushId, BrushPreset> = {
  pencil: {
    name: 'Pencil',
    settings: {
      ...base,
      diameter: 6,
      spacing: 0.1,
      minSizeFraction: 0.5,
      fullOpacityPressure: 0.8,
      tip: { hardness: 0.5, grain: 0.85, grainScale: 1.5, scatter: 0 },
    },
  },
  ink: {
    name: 'Ink pen',
    settings: { ...base, tip: { hardness: 0.9, grain: 0, grainScale: 1, scatter: 0 } },
  },
  pastel: {
    name: 'Soft pastel',
    settings: {
      ...base,
      diameter: 48,
      spacing: 0.08,
      minSizeFraction: 0.4,
      fullOpacityPressure: 0.6,
      tip: { hardness: 0, grain: 0.7, grainScale: 4, scatter: 0 },
    },
  },
  marker: {
    name: 'Marker',
    settings: {
      ...base,
      diameter: 28,
      opacity: 0.7,
      pressureAffectsSize: false,
      pressureAffectsOpacity: false,
      tip: { hardness: 0.95, grain: 0, grainScale: 1, scatter: 0 },
    },
  },
  spray: {
    name: 'Spray paint',
    settings: {
      ...base,
      diameter: 64,
      spacing: 0.25,
      pressureAffectsSize: false,
      tip: { hardness: 0.9, grain: 0, grainScale: 1, scatter: 14 },
    },
  },
};

/** A fresh copy of every brush's starting settings, all with `color`. */
export function presetSettings(color: [number, number, number]): Record<BrushId, BrushSettings> {
  const out = {} as Record<BrushId, BrushSettings>;
  for (const id of BRUSH_IDS) out[id] = { ...BRUSH_PRESETS[id].settings, tip: { ...BRUSH_PRESETS[id].settings.tip }, color: [...color] };
  return out;
}
