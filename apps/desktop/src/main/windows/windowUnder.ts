export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * The window a floating window sits in front of: the one it covers most, else the most recent one
 * on its display, else the most recent one anywhere. `stack` is most recently focused first, so
 * two windows covered equally (one behind the other) resolve to the one on top.
 */
export function windowUnder<T extends { bounds: Rect; display: number }>(
  rect: Rect,
  display: number,
  stack: readonly T[],
): T | undefined {
  let best: T | undefined;
  let area = 0;
  for (const w of stack) {
    const a = overlap(rect, w.bounds);
    if (a > area) {
      best = w;
      area = a;
    }
  }
  return best ?? stack.find((w) => w.display === display) ?? stack[0];
}
