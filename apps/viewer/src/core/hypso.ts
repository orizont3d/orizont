// The hypsometric tint: the heights coloured by the theme's ramp, stretched to the range of the place in view (a
// valley city and a mountain get the whole ramp each), under a multidirectional hillshade lit around the real sun.
// Pure maths here; the map layer is a MapLibre `color-relief` on the place's terrain source.

/** fx.hypso.*. Off by default (nothing changes until a theme or the panel turns it on). */
import { parseHex, type RGB } from './color';
import { schemeRamp } from './hypso-ramps';
export const HYPSO = {
  enabled: false,
  /** Comma-separated colours, low to high, or a classic scheme's name ('higher-lighter', 'humid': core/hypso-ramps.ts,
   *  ); empty = the theme's palette.ramp. */
  ramp: '',
  /** Stretch the ramp to the heights in view (3D terrain on) instead of the fixed min / max below. */
  stretch: true,
  min: 0,
  max: 2000,
  /** Percentiles that bound the stretch, so a single peak or pit does not flatten the rest. */
  clip: 2,
  opacity: 0.55,
  /** >1 spends more of the ramp on the low ground, <1 on the high ground. */
  gamma: 1,
  /** Colour stops along the ramp (the expression's resolution). */
  steps: 12,
  /** The hillshade lit from four directions around the sun instead of one. */
  multidirectional: true,
  /** Finish F1: each of the four lights in its own colour (warm from the sun, cool from the sides and behind), the
   *  shadows violet and blue instead of black (coloured hillshades). */
  colouredLight: true,
};
export type HypsoLook = typeof HYPSO;

/** The p-th and (100-p)-th percentiles of the heights (NaN ignored); null without samples; a flat range gets 1 m. */
export function heightRange(samples: number[], clip = 2): { min: number; max: number } | null {
  const v = samples.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const at = (p: number) => v[Math.min(v.length - 1, Math.max(0, Math.round((p / 100) * (v.length - 1))))];
  const min = at(clip), max = at(100 - clip);
  return max - min < 1 ? { min, max: min + 1 } : { min, max };
}


/** The ramp's colours: a named scheme's, the token's list when every entry is a hex colour, else the theme's ramp. */
export function rampOf(token: string, themeRamp: string[]): string[] {
  const scheme = schemeRamp(token);
  if (scheme) return scheme;
  const list = token.split(',').map((x) => x.trim()).filter(Boolean);
  return list.length >= 2 && list.every((x) => parseHex(x)) ? list : themeRamp;
}

/** The colour at t in 0..1 along the ramp, as '#rrggbb'. */
export function colourAt(ramp: string[], t: number): string {
  const cs = ramp.map(parseHex).filter((x): x is RGB => !!x);
  if (!cs.length) return '#808080';
  if (cs.length === 1) return ramp[0];
  const x = Math.min(1, Math.max(0, t)) * (cs.length - 1);
  const i = Math.min(cs.length - 2, Math.floor(x)), f = x - i;
  const c = cs[i].map((v, k) => Math.round(v + (cs[i + 1][k] - v) * f));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** The `color-relief-color` expression: `steps` stops from min to max, the colour at (k / steps) ^ (1 / gamma). */
export function hypsoExpression(min: number, max: number, ramp: string[], gamma = 1, steps = 12): unknown[] {
  const n = Math.max(2, Math.round(steps));
  const out: unknown[] = ['interpolate', ['linear'], ['elevation']];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    out.push(Math.round((min + (max - min) * t) * 10) / 10, colourAt(ramp, Math.pow(t, 1 / Math.max(0.1, gamma))));
  }
  return out;
}

/** Four light directions around the sun's azimuth (the multidirectional hillshade), and their altitudes. */
export function multiLight(azimuth: number, up: boolean): { direction: number[]; altitude: number[] } {
  const base = up ? azimuth : 315;
  const norm = (a: number) => Math.round(((a % 360) + 360) % 360);
  return { direction: [norm(base - 45), norm(base), norm(base + 45), norm(base + 90)], altitude: [30, 45, 30, 20] };
}

/** The colours of the four lights of multiLight (az-45, az, az+45, az+90) and of their shadows (finish F1): the sun's
 *  own light warm, the side and back lights cool, the shadows violet / blue; at night all neutral and dim. */
export function colouredLights(up: boolean): { highlight: string[]; shadow: string[] } {
  if (!up) return { highlight: ['#b8c0d8', '#c4cbe0', '#b8c0d8', '#aab3cc'], shadow: ['#10131c', '#0d1018', '#10131c', '#121520'] };
  return { highlight: ['#ffe2b8', '#fff4dc', '#d9e6ff', '#c9d2ff'], shadow: ['#3d2c55', '#2c2338', '#24344f', '#2a2f4a'] };
}

/** The heights an altitude bar labels (F24): the min and the max, rounded to a step of 10, 20, 50, 100, 200, 500 or
 *  1000 m that gives four to seven labels, the inner ones on round numbers. */
export function altitudeTicks(min: number, max: number): number[] {
  if (!(max > min)) return [Math.round(min)];
  const span = max - min;
  const step = [10, 20, 50, 100, 200, 500, 1000].find((st) => span / st <= 6) ?? 1000;
  const out: number[] = [Math.round(min)];
  for (let v = Math.ceil(min / step) * step; v < max; v += step) if (v - out[out.length - 1] >= step * 0.4) out.push(v);
  if (Math.round(max) - out[out.length - 1] >= step * 0.4) out.push(Math.round(max)); else out[out.length - 1] = Math.round(max);
  return out;
}
