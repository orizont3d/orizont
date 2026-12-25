import { metresPerPixel } from './scale';

/** MapLibre's own field of view (0.6435 rad). */
export const DEFAULT_FOV = 36.87;
/** Narrow enough that a 100 m tower at the frame's edge leans under a pixel at city zooms; MapLibre allows 0.1. */
export const PLAN_FOV = 1;

/** The field of view at `t` (0..1) of the move: even steps in the camera's distance (tan of the half angle), eased. */
export function fovAt(t: number, from: number, to: number): number {
  const k = Math.min(1, Math.max(0, t));
  const e = k * k * (3 - 2 * k);
  const half = (d: number) => Math.log(Math.tan((d * Math.PI) / 360));
  return (Math.atan(Math.exp(half(from) + (half(to) - half(from)) * e)) * 360) / Math.PI;
}

/** A CSS pixel is 0.264583 mm (96 per inch). */
const PX_M = 0.0254 / 96;

/** The plan's numeric scale on screen ("1:N"), rounded to two significant figures; at the centre in Web Mercator. */
export function scaleRatio(lat: number, zoom: number): { n: number; label: string } {
  const raw = metresPerPixel(lat, zoom) / PX_M;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(raw)) - 1);
  const n = Math.max(1, Math.round(raw / p) * p);
  return { n, label: `1:${n.toLocaleString('en-US').replace(/,/g, ' ')}` };
}
