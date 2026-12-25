// Each pool in its lamp's own light from OSM (`light`: sodium, LED, warm, cold; the theme's warm light where the
// tag is missing). Data: the lamps are OSM's (A); the pool's size and falloff are a drawing. `roadLamps` puts the
// city layer's own pools on MAX too.
import { parseHex } from '../core/color';
import { lampColour, type LampLight } from '../core/street-lamps';

export interface LightMapLook { enabled: boolean; /** Pool radius (m). */ radius: number; /** Brightness at the centre, 0..1. */ gain: number; /** The city layer's road lamps blended with MAX as well. */ roadLamps: boolean;
  /** The light of a lamp with no `light` tag ('' = the theme's warm light, ui.sun). A theme whose ui.sun is a
   *  saturated orange (noapte: #ff952f) sets a lamp's own light here: under the neon-night grade that orange turned the
   *  rows of pools along the lit boulevards into red bands at the overview zooms. */
  color: string }
export const LIGHT_MAP: LightMapLook = { enabled: false, radius: 14, gain: 0.55, roadLamps: true, color: '' };

/** The light of an untagged lamp's pool: the look's own colour, else the theme's warm light. */
export const poolFallback = (look: Pick<LightMapLook, 'color'>, themeSun: string) => look.color || themeSun;

/** The pool's light (linear 0..1 rgb) `r` metres from its lamp of light `light`, at night weight `night`. */
export function poolAt(look: LightMapLook, light: LampLight, fallback: string, r: number, night: number): [number, number, number] {
  const c = parseHex(lampColour(light, fallback)) ?? [255, 209, 102];
  const k = look.gain * Math.max(0, Math.min(1, night)) * (r >= look.radius ? 0 : Math.exp((-4 * r * r) / (look.radius * look.radius)));
  return [c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k];
}

/** MAX blending, as the GPU does it: per channel the brighter of what is there and what comes. */
export const maxBlend = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
