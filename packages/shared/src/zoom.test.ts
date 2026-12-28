import { describe, expect, it } from 'vitest';
import { zoomMeter } from './zoom';

describe('zoomMeter', () => {
  it('is empty at 100 % and full at the limits', () => {
    expect(zoomMeter(1)).toBe(0);
    expect(zoomMeter(1.001)).toBe(0);
    expect(zoomMeter(5)).toBe(1);
    expect(zoomMeter(0.25)).toBe(-1);
  });

  it('grows with the ratio, not the difference', () => {
    expect(zoomMeter(2)).toBeCloseTo(Math.log(2) / Math.log(5));
    expect(zoomMeter(0.5)).toBeCloseTo(-0.5);
    expect(zoomMeter(1.1)).toBeGreaterThan(0);
    expect(zoomMeter(1.1)).toBeLessThan(zoomMeter(1.2));
    expect(zoomMeter(0.9)).toBeLessThan(0);
  });

  it('never leaves its range', () => {
    expect(zoomMeter(40)).toBe(1);
    expect(zoomMeter(0)).toBe(-1);
  });
});
