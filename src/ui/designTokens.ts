/**
 * The design system's colours for what the GPU draws over the canvases
 * (selection outline, arrows, highlights): the same values as the CSS tokens
 * in style.css, as 0..1 RGB. designSystem.test.ts keeps them equal.
 */
export const GPU_COLORS = {
  /** --color-accent: the selection outline, arrows. */
  accent: hexToRgb('#0086ff'),
  /** --color-warning: the outline that marks a canvas an undo or redo just changed. */
  warning: hexToRgb('#ff9f0a'),
  /** --color-danger-text: an arrow whose source was deleted. */
  danger: hexToRgb('#ff6b61'),
} as const;

/** The CSS token each colour above mirrors. */
export const GPU_COLOR_TOKENS: Record<keyof typeof GPU_COLORS, string> = {
  accent: '--color-accent',
  warning: '--color-warning',
  danger: '--color-danger-text',
};

export function hexToRgb(hex: string): readonly [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
