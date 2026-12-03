import { describe, expect, it } from 'vitest';
import { ROUND_TIP } from '../brush/brushSettings';
import { FrameQueue, packDabs } from './frameQueue';

const dab = (x: number, y = 10) => ({ x, y, radius: 2, opacity: 1 });
const tip = ROUND_TIP;

describe('FrameQueue', () => {
  it('records ops in order, coalescing consecutive dab batches', () => {
    const q = new FrameQueue();
    q.clearMask();
    q.addDabs([dab(10)], tip);
    q.addDabs([dab(20)], tip);
    q.addDabs([dab(30)], { ...tip, grain: 1 }); // another tip: a new batch
    q.push({ kind: 'copies', zero: [1], copies: [] });
    const frame = q.drain();
    expect(frame.ops.map((o) => o.kind)).toEqual(['clearMask', 'dabs', 'dabs', 'copies']);
    expect(frame.ops[1]!.kind === 'dabs' && frame.ops[1]!.dabs).toHaveLength(2);
    expect(q.drain().ops).toEqual([]);
  });

  it('reports the prediction only when it changed', () => {
    const q = new FrameQueue();
    q.setPrediction([dab(10)], tip);
    expect(q.drain().prediction?.dabs).toHaveLength(1);
    expect(q.drain().prediction).toBeNull();
    q.setPrediction([], tip);
    expect(q.drain().prediction?.dabs).toEqual([]);
    q.setPrediction([], tip);
    expect(q.drain().prediction).toBeNull();
  });
});

describe('packDabs', () => {
  it('writes x, y, radius, opacity and the tip at the given dab offset', () => {
    const out = new Float32Array(24);
    packDabs({ dabs: [{ x: 1, y: 2, radius: 3, opacity: 0.5 }], tip: { hardness: 0.5, grain: 0.25, grainScale: 4, scatter: 0, roundness: 0.5, angle: 0 } }, out, 1);
    expect([...out.slice(12)]).toEqual([1, 2, 3, 0.5, 0.5, 0.25, 4, 0.5, 1, 0, 0, 0]);
  });
});
