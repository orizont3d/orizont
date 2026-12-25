// Relief with no light direction: the pipeline bakes three layers over the whole place
// (pipeline/sources/relief_light.py: R texture shading, G sky-view factor, B a hillshade averaged over 16 azimuths);
import { parseHex } from './color';

// here they are blended with the look's weights into one shade, drawn as a soft darkening in the hollows and a light
// lift on the ridges over the map. The same formula as the relief tuner's composite (weighted sum, then the shade
// window lo..hi). Pure; map/relief-light-tiles.ts applies it per tile.

export interface ReliefLightLook { texture: number; sky: number; hillshade: number; lo: number; hi: number; shadow: number; light: number; /** The lakes over the relief, with their stylised depth tint (relief-lakes.geojson). */ lakes: boolean; lakeDepth: number }
export const RELIEF_LIGHT: ReliefLightLook = { texture: 0.45, sky: 0.2, hillshade: 0.2, lo: 0.18, hi: 0.82, shadow: 0.55, light: 0.25, lakes: true, lakeDepth: 0.8 };

const DEEP = '#1b3a52';
/** The lake's colour at a depth ring (0 the shore .. 4 the middle): the map's water colour darkened towards a deep blue
 *  by the ring and the look's strength. A stylised tint from the distance to the shore, not bathymetry. */
export function lakeTint(water: string, depth: number, strength: number): string {
  const a = parseHex(water) ?? [111, 168, 220], b = parseHex(DEEP)!;
  const t = Math.min(1, Math.max(0, (depth / 4) * strength));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** The shade 0..1 of one baked pixel (r, g, b in 0..255). The weights are used as given (they need not add to 1). */
export function lightShade(r: number, g: number, b: number, k: ReliefLightLook): number {
  const s = (k.texture * r + k.sky * g + k.hillshade * b) / 255;
  return Math.min(1, Math.max(0, (s - k.lo) / Math.max(k.hi - k.lo, 1e-6)));
}

/** The overlay pixel for a shade: black with alpha below the middle, white with alpha above (RGBA 0..255). */
export function lightPixel(shade: number, k: ReliefLightLook): [number, number, number, number] {
  return shade < 0.5 ? [0, 0, 0, Math.round((0.5 - shade) * 2 * k.shadow * 255)] : [255, 255, 255, Math.round((shade - 0.5) * 2 * k.light * 255)];
}
