import { describe, expect, it } from 'vitest';
import { ToolState } from './tools';

describe('ToolState brushes', () => {
  it('remembers size and opacity per brush', () => {
    const tools = new ToolState();
    tools.selectBrush('pencil');
    tools.brush.diameter = 3;
    tools.selectBrush('marker');
    tools.brush.diameter = 40;
    tools.selectBrush('pencil');
    expect(tools.brush.diameter).toBe(3);
    expect(tools.brushes.marker.diameter).toBe(40);
    expect(tools.brushes.marker.opacity).toBe(0.6); // the marker's own default
  });

  it('shares the colour between all brushes', () => {
    const tools = new ToolState();
    tools.setColor([1, 0, 0]);
    tools.selectBrush('spray');
    expect(tools.brush.color).toEqual([1, 0, 0]);
  });

  it('treats the bucket like the brush for size and opacity', () => {
    const tools = new ToolState();
    tools.selectBrush('pastel');
    tools.setTool('fill');
    expect(tools.paintingTool).toBe('brush');
    expect(tools.editableSettings).toBe(tools.brushes.pastel);
  });

  it('selecting a brush selects the brush tool', () => {
    const tools = new ToolState();
    tools.setTool('eraser');
    tools.selectBrush('ink');
    expect(tools.current).toBe('brush');
  });
});
