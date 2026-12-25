// The chromatic hillshade (fx.chromaticHillshade): the relief lit from three directions, each light in its own
// color, so a slope's color says which way it faces, not only how lit it is (one light leaves half of the terrain
// in one flat shadow). 'screen' = colored lights over dark shadows (reads on a dark map); 'multiply' = colored
// shadows under white lights (reads on a light map). Hues that sit next to each other on the color wheel give the
// calmest result; three far apart (red, green, blue) the loudest. A look on the terrain already on the map, no new
// data. Pure; the layer is MapLibre's multidirectional hillshade (map/terrain-look.ts).
import { parseHex } from './color';

export interface ChromaticHillshadeLook {
  enabled: boolean;
  /** The middle light's azimuth in degrees from north, clockwise; -1 = the real Sun's while it is up (315 at night). */
  azimuth: number;
  /** Degrees between the three lights (120 = all round the compass; 45 = a fan round the middle one). */
  spread: number;
  /** The lights' height over the horizon in degrees (low = long, grazing shade). */
  altitude: number;
  /** Three comma-separated colors, for the lights at azimuth - spread, azimuth, azimuth + spread. */
  colors: string;
  /** The other end of each light: the shadow color in 'screen', the highlight color in 'multiply'. */
  base: string;
  blend: 'screen' | 'multiply';
  /** The hillshade's exaggeration, 0..1. */
  strength: number;
}

export const CHROMATIC_HILLSHADE: ChromaticHillshadeLook = { enabled: false, azimuth: -1, spread: 120, altitude: 35, colors: '#ff5a4d,#ffd24d,#4d8dff', base: '', blend: 'screen', strength: 0.6 };

const norm = (a: number) => Math.round(((a % 360) + 360) % 360);

/** The three colors of `colors`: every entry must be a hex color, else (or with fewer than three) the defaults; more
 *  than three keep the first three. */
export function chromaticColors(colors: string): [string, string, string] {
  const list = colors.split(',').map((x) => x.trim()).filter(Boolean);
  const ok = list.length >= 3 && list.slice(0, 3).every((x) => parseHex(x));
  const [a, b, c] = ok ? list : CHROMATIC_HILLSHADE.colors.split(',');
  return [a, b, c];
}

/** The three lights for MapLibre's multidirectional hillshade: their directions (round the look's azimuth, or the
 *  Sun's when it is -1 and the Sun is up), altitudes, highlight and shadow colors (one entry per light). */
export function chromaticLights(look: ChromaticHillshadeLook, sun?: { azimuth: number; altitude: number }): { direction: number[]; altitude: number[]; highlight: string[]; shadow: string[] } {
  const mid = look.azimuth >= 0 ? look.azimuth : sun && sun.altitude > 0 ? sun.azimuth : 315;
  const spread = Math.min(180, Math.max(5, look.spread));
  const alt = Math.min(85, Math.max(5, look.altitude));
  const cols = chromaticColors(look.colors);
  const multiply = look.blend === 'multiply';
  const base = look.base && parseHex(look.base) ? look.base : multiply ? '#ffffff' : '#000000';
  const same = [base, base, base];
  return { direction: [norm(mid - spread), norm(mid), norm(mid + spread)], altitude: [alt, alt, alt], highlight: multiply ? same : cols, shadow: multiply ? cols : same };
}
