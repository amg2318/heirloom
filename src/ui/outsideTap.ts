import { GESTURES } from '../config';

/**
 * Recognises a tap: one pointer pressed and lifted without moving, with no
 * other pointer down meanwhile. A pan or pinch (a second finger, or a
 * pointer that moved) is never a tap, so the view can still be moved
 * without the tap's action happening. Pure: the caller feeds it events.
 */
export class TapTracker {
  private readonly down = new Map<number, { x: number; y: number }>();
  /** The pointer that may become a tap (null: none, or spoiled). */
  private candidate: number | null = null;

  constructor(private readonly maxMovePx = GESTURES.tapMaxMovementPx) {}

  press(id: number, x: number, y: number): void {
    this.candidate = this.down.size === 0 ? id : null;
    this.down.set(id, { x, y });
  }

  move(id: number, x: number, y: number): void {
    const start = this.down.get(id);
    if (start && id === this.candidate && Math.hypot(x - start.x, y - start.y) > this.maxMovePx) this.candidate = null;
  }

  /** The pointer lifted (or was cancelled): true if that made a tap. */
  release(id: number, cancelled = false): boolean {
    if (!this.down.delete(id)) return false;
    const tap = !cancelled && id === this.candidate;
    if (id === this.candidate) this.candidate = null;
    return tap;
  }
}

/**
 * Calls `onTap` when the user taps outside every element `inside` returns.
 * Listens in the capture phase on `window`, so it sees taps that other
 * handlers stop. Returns a function that stops listening.
 */
export function watchOutsideTaps(inside: () => readonly Element[], onTap: () => void): () => void {
  const tracker = new TapTracker();
  /** Pointers that started inside: never taps outside. */
  const startedInside = new Set<number>();
  const press = (e: PointerEvent): void => {
    const target = e.target instanceof Node ? e.target : null;
    if (target && inside().some((el) => el.contains(target))) startedInside.add(e.pointerId);
    tracker.press(e.pointerId, e.clientX, e.clientY);
  };
  const move = (e: PointerEvent): void => tracker.move(e.pointerId, e.clientX, e.clientY);
  const release = (e: PointerEvent): void => {
    const tap = tracker.release(e.pointerId, e.type === 'pointercancel');
    const wasInside = startedInside.delete(e.pointerId);
    if (tap && !wasInside) onTap();
  };
  const options = { capture: true, passive: true };
  window.addEventListener('pointerdown', press, options);
  window.addEventListener('pointermove', move, options);
  window.addEventListener('pointerup', release, options);
  window.addEventListener('pointercancel', release, options);
  return () => {
    window.removeEventListener('pointerdown', press, options);
    window.removeEventListener('pointermove', move, options);
    window.removeEventListener('pointerup', release, options);
    window.removeEventListener('pointercancel', release, options);
  };
}
