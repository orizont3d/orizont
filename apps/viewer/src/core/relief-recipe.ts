// How the relief picture is made, shown rather than told: one real terrain tile of the place in three cumulative
// steps, heights as grey, plus the theme's colour ramp by height, plus the hillshade from the sun of the hour. Pure
// pixel maths; the strip in the inspector draws it, and the clip cartouche can reuse it.

import { parseHex, type RGB } from './color';
export type { RGB };

/** '#rrggbb' to channels (black for anything else). */
export function rgb(hex: string): RGB {
  return parseHex(hex) ?? [0, 0, 0];
}

/** A colour from the ramp at t in 0..1 (linear between the stops). */
export function rampAt(ramp: RGB[], t: number): RGB {
  if (ramp.length === 1) return ramp[0];
  const x = Math.min(1, Math.max(0, t)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x)), f = x - i;
  const a = ramp[i], b = ramp[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** The lowest and highest height of the tile, ignoring NaN; a flat tile gets a 1 m span so nothing divides by zero. */
export function heightRange(heights: Float32Array): { min: number; max: number } {
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < heights.length; i++) { const h = heights[i]; if (Number.isNaN(h)) continue; if (h < min) min = h; if (h > max) max = h; }
  if (!Number.isFinite(min)) return { min: 0, max: 1 };
  return max - min < 1 ? { min, max: min + 1 } : { min, max };
}

/** Hillshade in 0..1 per cell (Horn's slope and aspect, like GDAL's), lit from `azimuth` degrees from north clockwise
 *  at `altitude` degrees above the horizon; `mpp` is the cell size in metres and `z` an exaggeration of the heights.
 *  At night (altitude <= 0) the light comes from a low 15 degrees so the forms still read. */
export function hillshade(heights: Float32Array, w: number, h: number, mpp: number, azimuth: number, altitude: number, z = 1): Float32Array {
  const out = new Float32Array(w * h);
  const alt = Math.max(15, altitude) * (Math.PI / 180);
  // GDAL's convention: azimuth measured from the x axis, so 360 - azimuth + 90.
  const az = ((360 - azimuth + 90) % 360) * (Math.PI / 180);
  const at = (x: number, y: number) => { const v = heights[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))]; return Number.isNaN(v) ? 0 : v * z; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = at(x - 1, y - 1), b = at(x, y - 1), c = at(x + 1, y - 1);
    const d = at(x - 1, y), f = at(x + 1, y);
    const g = at(x - 1, y + 1), hh = at(x, y + 1), i = at(x + 1, y + 1);
    const dzdx = ((c + 2 * f + i) - (a + 2 * d + g)) / (8 * mpp);
    const dzdy = ((g + 2 * hh + i) - (a + 2 * b + c)) / (8 * mpp);
    const slope = Math.atan(Math.hypot(dzdx, dzdy));
    const aspect = Math.atan2(dzdy, -dzdx);
    const v = Math.sin(alt) * Math.cos(slope) + Math.cos(alt) * Math.sin(slope) * Math.cos(az - aspect);
    out[y * w + x] = Math.min(1, Math.max(0, v));
  }
  return out;
}

export interface ReliefLook {
  /** The theme's ramp, low to high. */
  ramp: string[];
  /** The hillshade's shadow and highlight colours (the relief module's own). */
  shadow: string;
  highlight: string;
  /** How much the shade darkens / lightens the colour (0..1). */
  strength: number;
}

/** The three steps as RGBA buffers of w x h: heights as grey, the ramp by height, the ramp with the hillshade. */
export function reliefSteps(heights: Float32Array, w: number, h: number, mpp: number, look: ReliefLook, sun: { azimuth: number; altitude: number }, exaggeration = 1): [Uint8ClampedArray<ArrayBuffer>, Uint8ClampedArray<ArrayBuffer>, Uint8ClampedArray<ArrayBuffer>] {
  const { min, max } = heightRange(heights);
  const ramp = look.ramp.map(rgb);
  const shade = hillshade(heights, w, h, mpp, sun.azimuth, sun.altitude, exaggeration);
  const sh = rgb(look.shadow), hi = rgb(look.highlight);
  const px = () => new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
  const grey = px(), colour = px(), shaded = px();
  for (let i = 0; i < w * h; i++) {
    const t = Number.isNaN(heights[i]) ? 0 : (heights[i] - min) / (max - min);
    const g = Math.round(40 + 200 * t);
    grey[i * 4] = g; grey[i * 4 + 1] = g; grey[i * 4 + 2] = g; grey[i * 4 + 3] = 255;
    const c = rampAt(ramp, t);
    colour[i * 4] = c[0]; colour[i * 4 + 1] = c[1]; colour[i * 4 + 2] = c[2]; colour[i * 4 + 3] = 255;
    // Shade below 0.5 blends towards the shadow colour, above it towards the highlight; the strength scales both.
    const s = (shade[i] - 0.5) * 2 * look.strength;
    const target = s < 0 ? sh : hi, k = Math.abs(s);
    shaded[i * 4] = c[0] + (target[0] - c[0]) * k; shaded[i * 4 + 1] = c[1] + (target[1] - c[1]) * k; shaded[i * 4 + 2] = c[2] + (target[2] - c[2]) * k; shaded[i * 4 + 3] = 255;
  }
  return [grey, colour, shaded];
}
