import { describe, expect, it } from 'vitest';
import { windowUnder } from './windowUnder';

const left = { id: 'left', bounds: { x: 0, y: 0, width: 1400, height: 900 }, display: 1 };
const right = { id: 'right', bounds: { x: 1512, y: 0, width: 1800, height: 1000 }, display: 2 };

describe('windowUnder', () => {
  it('picks the window the floating one is in front of, whichever was focused last', () => {
    const little = { x: 2000, y: 200, width: 560, height: 720 };
    expect(windowUnder(little, 2, [left, right])?.id).toBe('right');
    expect(windowUnder(little, 2, [right, left])?.id).toBe('right');
  });

  it('picks the window covered most when the floating one straddles two', () => {
    const little = { x: 1300, y: 100, width: 560, height: 720 };
    expect(windowUnder(little, 1, [left, right])?.id).toBe('right');
  });

  it('picks the one on top when two stacked windows are covered equally', () => {
    const behind = { id: 'behind', bounds: left.bounds, display: 1 };
    const little = { x: 100, y: 100, width: 560, height: 720 };
    expect(windowUnder(little, 1, [left, behind])?.id).toBe('left');
    expect(windowUnder(little, 1, [behind, left])?.id).toBe('behind');
  });

  it('falls back to the window on the same display, then to the most recent one', () => {
    const apart = { x: 3400, y: 0, width: 400, height: 300 };
    expect(windowUnder(apart, 2, [left, right])?.id).toBe('right');
    expect(windowUnder(apart, 3, [left, right])?.id).toBe('left');
    expect(windowUnder(apart, 3, [])).toBeUndefined();
  });
});
