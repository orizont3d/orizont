// The camera of the map as a pinhole over a flat ground (version 2 of fx.windFlow): what the wind's particles need
// to fill the WHOLE viewport at any zoom, pitch and bearing, without asking the map. Pure, so the coverage is tested
// without a browser. The ground is ONE plane (no terrain): over relief the particles slide a little against the
// hills, as version 1 did.
const RAD = Math.PI / 180;

export interface FlowView {
  /** The viewport in CSS pixels. */
  width: number; height: number;
  /** Where the map's center falls on the screen (px from the top left): the middle, unless the map is padded. */
  cx: number; cy: number;
  /** Degrees. */
  pitch: number; bearing: number;
  /** The vertical field of view, radians (MapLibre's default is 0.6435). */
  fov: number;
  /** Metres of the layer's local frame per pixel at the map's center. */
  mpp: number;
  /** The map's center in the layer's local metres (x east, y north). */
  ox: number; oy: number;
}

export const MAP_FOV = 0.6435011087932844;
/** The far limit: the ground further than this many times the distance to the center is not seeded (near the
 *  horizon a pixel covers kilometres). */
export const FAR_SCALE = 5;

/** The distance from the camera to the map's center, px. */
export const cameraDistance = (v: FlowView) => v.height / 2 / Math.tan(v.fov / 2);

/** How much further than the center the ground under the screen row `sy` (px from the center's row, down positive)
 *  is from the camera, along its axis: 1 at the center, more above it, less below; Infinity at and over the horizon. */
export function scaleAtRow(v: FlowView, sy: number): number {
  const p = v.pitch * RAD, d = cameraDistance(v), den = sy * Math.sin(p) + d * Math.cos(p);
  return den > 1e-9 ? (d * Math.cos(p)) / den : Infinity;
}

/** The screen row (px from the center's row) whose ground is `s` times as far as the center. A flat view has every
 *  row at 1: it gives 0. */
export function rowAtScale(v: FlowView, s: number): number {
  const p = v.pitch * RAD, d = cameraDistance(v);
  return Math.sin(p) < 1e-6 ? 0 : (d * Math.cos(p) * (1 / s - 1)) / Math.sin(p);
}

/** The ground under a screen point (px from the top left), local metres into `out`; false over the far limit. */
export function groundAt(v: FlowView, px: number, py: number, out: Float64Array | number[]): boolean {
  const sx = px - v.cx, sy = py - v.cy, p = v.pitch * RAD, d = cameraDistance(v), s = scaleAtRow(v, sy);
  if (!(s > 0) || s > FAR_SCALE * 1.0001) return false;
  const gx = s * sx, gy = -d * Math.sin(p) + s * (-sy * Math.cos(p) + d * Math.sin(p));
  const b = v.bearing * RAD, cb = Math.cos(b), sb = Math.sin(b);
  out[0] = v.ox + (gx * cb + gy * sb) * v.mpp; out[1] = v.oy + (-gx * sb + gy * cb) * v.mpp;
  return true;
}

/** A ground point (local metres) on the screen: px from the top left into `out`, and its scale (see scaleAtRow) as
 *  the return value; 0 when it is behind the camera. */
export function screenOf(v: FlowView, x: number, y: number, out: Float64Array | number[]): number {
  const b = v.bearing * RAD, cb = Math.cos(b), sb = Math.sin(b), ex = (x - v.ox) / v.mpp, ny = (y - v.oy) / v.mpp;
  const gx = ex * cb - ny * sb, gy = ex * sb + ny * cb;
  const p = v.pitch * RAD, d = cameraDistance(v), zf = gy * Math.sin(p) + d;
  if (zf <= 1e-9) return 0;
  out[0] = v.cx + (d * gx) / zf; out[1] = v.cy - (d * gy * Math.cos(p)) / zf;
  return zf / d;
}

/** Screen pixels² one square metre of ground covers where the scale is `s`: cos(pitch) / (s³ mpp²). */
export const screenAreaPerM2 = (v: FlowView, s: number) => Math.cos(v.pitch * RAD) / (s * s * s * v.mpp * v.mpp);

/** The rows of the screen that show seeded ground: from the far limit (or the top) to the bottom, px from the top. */
export function seededRows(v: FlowView): [number, number] {
  const top = Math.sin(v.pitch * RAD) < 1e-6 ? 0 : Math.max(0, v.cy + rowAtScale(v, FAR_SCALE));
  return [Math.min(top, v.height), v.height];
}
