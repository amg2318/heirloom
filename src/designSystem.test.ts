/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GPU_COLOR_TOKENS, GPU_COLORS, hexToRgb } from './ui/designTokens';

/**
 * Keeps style.css on the design system (docs/design-system.md): colours, text
 * styles and corners come from the tokens at the top of the file, and every
 * token is documented. A failure here means a value was written inline:
 * use a token, or add one (to style.css and the doc) if none fits.
 */

// Read from disk: Vitest hands CSS imports (even `?raw`) to tests empty.
const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
const doc = readFileSync(new URL('../docs/design-system.md', import.meta.url), 'utf8');

/** The first `:root { … }` block holds the tokens; the rules follow it. */
const tokensEnd = css.indexOf('}', css.indexOf(':root {')) + 1;
const tokenBlock = css.slice(0, tokensEnd);
const rules = css.slice(tokensEnd).replace(/\/\*[\s\S]*?\*\//g, ''); // comments may mention values

const tokens = new Map([...tokenBlock.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], (m[2] ?? '').trim()]));

/** Lines of `rules` matching `pattern`, for a readable failure. */
function offending(pattern: RegExp): string[] {
  return rules.split('\n').filter((line) => pattern.test(line)).map((line) => line.trim());
}

describe('style.css follows the design system', () => {
  it('writes no colour inline (use a --color-* token)', () => {
    expect(offending(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i)).toEqual([]);
  });

  it('sets text only through the --text-* styles (a weight may be changed)', () => {
    expect(offending(/font-size|font-family:(?!\s*var\(--font-)|\bfont:(?!\s*(var\(--text-|inherit))/)).toEqual([]);
    expect(offending(/font-weight:(?!\s*(400|500|600);)/)).toEqual([]);
  });

  it('rounds corners only with the --radius-* tokens (or a circle)', () => {
    expect(offending(/border-radius:(?!\s*(var\(--radius-|50%|calc\(var\(--radius-|0 0 var\(--radius-))/)).toEqual([]);
  });

  it('uses only custom properties that exist', () => {
    const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    expect([...used].filter((name) => !defined.has(name))).toEqual([]);
  });

  it('documents every token', () => {
    expect([...tokens.keys()].filter((name) => !doc.includes(`\`${name}\``))).toEqual([]);
  });

  it('draws on the GPU with the same colours as the CSS tokens', () => {
    for (const [key, token] of Object.entries(GPU_COLOR_TOKENS)) {
      expect(GPU_COLORS[key as keyof typeof GPU_COLORS], token).toEqual(hexToRgb(tokens.get(token)!));
    }
  });
});
