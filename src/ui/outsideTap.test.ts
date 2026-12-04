import { describe, expect, it } from 'vitest';
import { TapTracker } from './outsideTap';

describe('TapTracker', () => {
  it('a press and release in place is a tap', () => {
    const t = new TapTracker(10);
    t.press(1, 100, 100);
    t.move(1, 104, 103);
    expect(t.release(1)).toBe(true);
  });

  it('a pointer that moved is a pan, not a tap', () => {
    const t = new TapTracker(10);
    t.press(1, 100, 100);
    t.move(1, 100, 120);
    t.move(1, 100, 100); // coming back doesn't make it a tap again
    expect(t.release(1)).toBe(false);
  });

  it('two fingers (a pinch or a two-finger tap) are never a tap', () => {
    const t = new TapTracker(10);
    t.press(1, 100, 100);
    t.press(2, 200, 100);
    expect(t.release(2)).toBe(false);
    expect(t.release(1)).toBe(false);
  });

  it('a finger lifted after the other one left is not a tap either', () => {
    const t = new TapTracker(10);
    t.press(1, 100, 100);
    t.press(2, 200, 100);
    expect(t.release(1)).toBe(false);
    expect(t.release(2)).toBe(false);
    // The next single press starts afresh.
    t.press(3, 0, 0);
    expect(t.release(3)).toBe(true);
  });

  it('a cancelled pointer is not a tap', () => {
    const t = new TapTracker(10);
    t.press(1, 100, 100);
    expect(t.release(1, true)).toBe(false);
  });
});
