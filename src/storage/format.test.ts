import { describe, expect, it } from 'vitest';
import { parseLastBrush } from './format';

describe('parseLastBrush', () => {
  it('keeps a brush, the eraser and the bucket', () => {
    expect(parseLastBrush({ tool: 'brush', brushId: 'ink', size: 24 })).toEqual({ tool: 'brush', brushId: 'ink', size: 24 });
    expect(parseLastBrush({ tool: 'eraser', size: 40 })).toEqual({ tool: 'eraser', size: 40 });
    expect(parseLastBrush({ tool: 'fill', size: 40 })).toEqual({ tool: 'fill' });
  });

  it('refuses anything else', () => {
    expect(parseLastBrush(undefined)).toBeUndefined();
    expect(parseLastBrush({ tool: 'brush', brushId: 'crayon', size: 4 })).toBeUndefined();
    expect(parseLastBrush({ tool: 'smudge' })).toBeUndefined();
    expect(parseLastBrush({ tool: 'eraser', size: -1 })).toEqual({ tool: 'eraser' });
  });
});
