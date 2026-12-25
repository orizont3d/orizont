// The haze toward the sun. The cheap stand-in for Mie scattering: a lobe pow(max(cos, 0), k) around the sun's
// direction (the usual Henyey-Greenstein approximation), and a cool tint growing with the cosine away from it. Off
// unless a look asks (fx.aerial.sun > 0): with 0 every colour is the fog's own, to the bit. The same numbers feed the
// Three layers' GLSL (three/aerial.ts aerialColor, its twin) and MapLibre's sky (the fog and horizon colours
// recomputed from the camera's bearing, map/aerial-sun.ts). Only the haze changes: the data layers keep their colours
// (the haze over them is the existing aerial perspective, whose strength is unchanged).
import { parseHex } from './color';
import { sunLocal } from './ink';

export interface SunwardLook {
  /** 0 = off .. 1: how much the haze turns toward the sun's colours. */
  sun: number;
  /** The lobe's exponent: higher = a narrower warm patch around the sun. */
  sunLobe: number;
  /** 0..1: the cool tint's share straight away from the sun. */
  sunCool: number;
  /** The warm haze's colour; '' = the theme's sun colour, lifted toward white (bright). */
  sunWarm: string;
  /** The cool haze's colour away from the sun. */
  sunCoolColor: string;
}

/** Off by default: the minimal template and every theme that does not ask keep the fog as it was. */
export const SUNWARD: SunwardLook = { sun: 0, sunLobe: 6, sunCool: 0.45, sunWarm: '', sunCoolColor: '#93a7bd' };

/** From this quality level up (core/quality.ts) the Three layers leave the lobe out (MapLibre's sky keeps it: it costs
 *  nothing there). The cost is one dot product and one pow per pixel, but the weakest GPUs come first. */
export const SUNWARD_MAX_LEVEL = 2;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** How much the lobe shows at a sun height (degrees): none once the sun is 6 degrees under the horizon, full from 2
 *  degrees over it while the sun is low, down to 40 % with a high sun (the haze is lit evenly at noon). */
export const sunwardDay = (altitude: number) => smooth(-6, 2, altitude) * (1 - 0.6 * smooth(10, 45, altitude));

/** The warm and cool weights (0..1) for a view whose direction makes `cos` with the sun's (1 = straight at it). */
export function sunwardWeights(cos: number, altitude: number, look: Pick<SunwardLook, 'sun' | 'sunLobe' | 'sunCool'>): { warm: number; cool: number } {
  const k = clamp01(look.sun) * sunwardDay(altitude);
  if (k <= 0) return { warm: 0, cool: 0 };
  const c = Math.min(1, Math.max(-1, cos));
  return { warm: k * Math.pow(Math.max(c, 0), Math.max(1, look.sunLobe)), cool: k * clamp01(look.sunCool) * Math.max(-c, 0) };
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => parseHex(hex) ?? [0, 0, 0];
const hex = (c: Rgb) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The warm haze's colour: the look's own, or the theme's sun colour a quarter of the way to white. */
export const warmHaze = (look: Pick<SunwardLook, 'sunWarm'>, sunColour: string) => (look.sunWarm ? hex(rgb(look.sunWarm)) : hex(lerp(rgb(sunColour), [255, 255, 255], 0.25)));

/** The haze's colour for those weights: first cooled, then warmed (GLSL: aerialColor). Weights of 0 give `fog` back. */
export function sunwardColor(fog: string, warm: string, cool: string, w: { warm: number; cool: number }): string {
  if (w.warm <= 0 && w.cool <= 0) return fog;
  return hex(lerp(lerp(rgb(fog), rgb(cool), w.cool), rgb(warm), w.warm));
}

/** The cosine between the horizon in the camera's bearing (degrees from north, clockwise) and the sun: MapLibre's fog
 *  lies along the horizon, so the view is taken level. */
export const skyViewCos = (bearing: number, azimuth: number, altitude: number) => Math.cos((altitude * Math.PI) / 180) * Math.cos(((bearing - azimuth) * Math.PI) / 180);

/** What the Three layers' uniforms get: the sun's unit vector (local frame, x east, y north, z up), the two colours, and
 *  [strength, lobe, cool share, the sun's height weight]; strength 0 at or above SUNWARD_MAX_LEVEL. */
export interface SunwardUniformValues { dir: [number, number, number]; warm: string; cool: string; look: [number, number, number, number] }
export function sunwardUniforms(look: SunwardLook, sun: { azimuth: number; altitude: number }, sunColour: string, level: number): SunwardUniformValues {
  const on = level < SUNWARD_MAX_LEVEL ? clamp01(look.sun) : 0;
  return { dir: sunLocal(sun.azimuth, sun.altitude), warm: warmHaze(look, sunColour), cool: look.sunCoolColor, look: [on, Math.max(1, look.sunLobe), clamp01(look.sunCool), sunwardDay(sun.altitude)] };
}
