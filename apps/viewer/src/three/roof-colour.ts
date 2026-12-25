//    flat top in a tin / membrane grey (varied the same way), a tagged roof:colour over both. Every colour is handed to
//    the shader as written (display values, as volumes-layer and maquette-layer do); the realism light is a factor in
//    display space, so a hex turned linear first came out near black (#a0614f -> 0.35 0.12 0.08). The slopes away from
//    the Sun keep at least ROOF_SHADE_FLOOR of what a face turned up gets at that hour, with half of the sky's blue cast.
// j. Snow is white in the Sun and bluish only in shade: the light on snow is neutral where the Sun reaches it (the warm
//    Sun plus the blue sky made it lilac), the sky's cool tint kept on the faces the Sun does not reach.
import { roofTint, roofVary } from '../core/building-detail';

export type Rgb = [number, number, number];

/** The flat tops' grey (zinc / tin sheet, bitumen membrane), the base of the per-building variation. */
export const FLAT_ROOF_GREY = '#8e9295';
/** The share of an up-turned face's light a slope in its own shade keeps. */
export const ROOF_SHADE_FLOOR = 0.72;
/** How much of the sky's colour cast stays on a roof in shade (the rest neutral). */
export const ROOF_SKY_CAST = 0.5;
/** The snow's tint in shade (multiplied on its grey level) and its floor there. */
export const SNOW_SHADE_TINT: Rgb = [0.84, 0.9, 1.0];
export const SNOW_SHADE_FLOOR = 0.6;

export interface RoofColourLook { roofColor: string; vary?: number; tagColours: boolean; plaster?: 'off' | 'real' | 'decorative' }

/** The colour a roof is drawn in (a hex or a CSS colour name, display values), or null for the walls' colour.
 *  `flat`: a flat top (no drawn shape), which takes the grey instead of the tile colour. */
export function roofBaseColour(p: Record<string, unknown>, seed: number, look: RoofColourLook, flat: boolean): string | null {
  if (look.tagColours && typeof p.roof_colour === 'string' && p.roof_colour.trim()) return p.roof_colour.trim();
  if (!look.roofColor) return null;
  const base = flat ? FLAT_ROOF_GREY : look.roofColor;
  if (look.vary) return roofVary(base, seed, look.vary);
  return look.plaster === 'decorative' ? roofTint(base, seed) : base;
}

const luma = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The light factor on a roof (display space): the face's own `shade`, half its sky cast taken out, and never under
 *  ROOF_SHADE_FLOOR of `up`, the light on a face turned to the sky at that hour (so night stays night). */
export function roofLight(shade: Rgb, up: Rgb): Rgb {
  const l = luma(shade), floor = ROOF_SHADE_FLOOR * luma(up);
  return shade.map((v) => Math.max(floor, l + (v - l) * ROOF_SKY_CAST)) as Rgb;
}

/** The light factor on snow: neutral at the face's grey level (at least `up`'s) where the Sun reaches it (`sun`, its
 *  cosine on the face times the shadow, 0..1), cool in shade (SNOW_SHADE_TINT, at least SNOW_SHADE_FLOOR of `up`). */
export function snowLight(shade: Rgb, up: Rgb, sun: number): Rgb {
  const l = luma(shade), u = luma(up), lit = smooth(0.05, 0.35, sun);
  const inShade = Math.max(l, SNOW_SHADE_FLOOR * u), inSun = Math.max(l, u);
  return SNOW_SHADE_TINT.map((t) => inShade * t + (inSun - inShade * t) * lit) as Rgb;
}

/** The GLSL twins of roofLight and snowLight. */
export const ROOF_LIGHT_GLSL = /* glsl */ `
float roofLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 roofLight(vec3 shade, vec3 up) {
  float l = roofLuma(shade);
  return max(vec3(${ROOF_SHADE_FLOOR.toFixed(3)} * roofLuma(up)), vec3(l) + (shade - vec3(l)) * ${ROOF_SKY_CAST.toFixed(3)});
}
vec3 snowLight(vec3 shade, vec3 up, float sun) {
  float l = roofLuma(shade), u = roofLuma(up), lit = smoothstep(0.05, 0.35, sun);
  float inShade = max(l, ${SNOW_SHADE_FLOOR.toFixed(3)} * u), inSun = max(l, u);
  vec3 tint = vec3(${SNOW_SHADE_TINT.map((v) => v.toFixed(3)).join(', ')});
  return mix(inShade * tint, vec3(inSun), lit);
}`;
