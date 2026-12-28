export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 5;

/** What the zoom indicator shows; `seq` makes a repeat at the same level (a limit, ⌘0 at 100 %) show again. */
export interface ZoomHudPayload {
  zoom: number;
  previous: number;
  seq: number;
  /** Centre of the page the zoom applies to, in window coordinates. */
  x: number;
}

/**
 * Where a zoom level sits between the limits, -1 (smallest) … 0 (100 %) … 1 (largest). Zoom is a
 * ratio, so the scale is logarithmic: 50 % is as far from normal as 200 % feels.
 */
export function zoomMeter(zoom: number): number {
  const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  if (Math.abs(z - 1) < 0.005) return 0;
  return z > 1 ? Math.log(z) / Math.log(ZOOM_MAX) : -Math.log(z) / Math.log(ZOOM_MIN);
}
