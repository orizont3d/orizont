// The valley mist's numbers (fx.valleyFog, the flat map's mist: map/terrain-look.ts). The relief turned upside down
// as a veil: opaque at the valley floor, clear `depth` metres above it, so the valleys fill and the ridges stand
// clear. `density` thickens or thins it; with `bySun` it follows the real Sun on the clip's clock: nothing in the
// night, rising before sunrise, whole round sunrise, burnt off as the Sun climbs. A look, not a fog record: the map
// that uses it says so (the real fog of an hour is fx.fogHeight.whenReal). Pure.
import { parseHex } from './color';

export interface ValleyMistLook {
  enabled: boolean;
  /** The valley floor (m above the sea) and the mist's depth over it (m). */
  floor: number;
  depth: number;
  /** The veil's opacity at the floor, 0..1, and a multiplier on it, 0..2 (the result is capped at 0.95). */
  opacity: number;
  density: number;
  /** '' = white on a light map, a night blue on a dark one. */
  color: string;
  /** Follow the Sun: none below `sunFrom` degrees, whole from `sunFull` to `sunHold`, gone from `sunGone` up. */
  bySun: boolean;
  sunFrom: number;
  sunFull: number;
  sunHold: number;
  sunGone: number;
  /** Kept on the 3D terrain too, draped over the relief (false = off with 3D terrain,
   *  as before, where the height fog does the volume). */
  drape?: boolean;
  /** 'veil' = thinning from the floor up (as before); 'flat' = one even tone up to a soft upper edge at floor + depth
   *  (a lid over the valley, for a light paper map where a white veil does not read). */
  profile?: 'veil' | 'flat';
  /** flat: metres under the top over which the tone thins (the soft upper edge). */
  soft?: number;
  /** flat: an ink line where the top meets the hills ('' = none), `edgeWidth` metres of height wide. */
  edge?: string;
  edgeWidth?: number;
  /** flat: the tone at the valley floor ('' = the same as above): the low air tinted, paler towards the top. Drawn. */
  groundColor?: string;
  /** flat: the floor tone's own opacity, 0..1 (-1 = the veil's): a dark low tone kept light on the paper. */
  groundOpacity?: number;
}

export const VALLEY_MIST: ValleyMistLook = { enabled: false, floor: 330, depth: 110, opacity: 0.75, color: '', density: 1, bySun: false, sunFrom: -10, sunFull: -3, sunHold: 4, sunGone: 14, drape: false, profile: 'veil', soft: 20, edge: '', edgeWidth: 3, groundColor: '', groundOpacity: -1 };

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The mist's share (0..1) for the Sun `altitudeDeg` over the horizon: 1 whatever the hour without `bySun`. */
export function mistShare(altitudeDeg: number, look: Pick<ValleyMistLook, 'bySun' | 'sunFrom' | 'sunFull' | 'sunHold' | 'sunGone'>): number {
  if (!look.bySun) return 1;
  const rise = smooth((altitudeDeg - look.sunFrom) / Math.max(1e-6, look.sunFull - look.sunFrom));
  const burn = 1 - smooth((altitudeDeg - look.sunHold) / Math.max(1e-6, look.sunGone - look.sunHold));
  return Math.round(Math.min(rise, burn) * 1000) / 1000;
}

/** The mist's color: the look's (a hex color), else by the map's mode. */
export const mistColor = (look: Pick<ValleyMistLook, 'color'>, mode: 'light' | 'dark'): string => (look.color && parseHex(look.color) ? look.color : mode === 'dark' ? '#8ea3b8' : '#ffffff');

/** The `color-relief-color` expression: the color with the floor's opacity at the floor, 45% of it half way up,
 *  none at the top (heights rounded to 0.1 m, the depth at least 1 m). */
export function mistExpression(look: Pick<ValleyMistLook, 'floor' | 'depth' | 'opacity' | 'density'> & Partial<Pick<ValleyMistLook, 'profile' | 'soft' | 'edge' | 'edgeWidth' | 'groundColor' | 'groundOpacity'>>, color: string): unknown[] {
  if (look.profile === 'flat') return lidExpression(look, color);
  const [r, g, b] = parseHex(color) ?? [255, 255, 255];
  const a = Math.min(0.95, Math.max(0, look.opacity * Math.max(0, look.density ?? 1)));
  const depth = Math.max(1, look.depth);
  const rgba = (x: number) => `rgba(${r}, ${g}, ${b}, ${Math.round(x * 1000) / 1000})`;
  const at = (h: number) => Math.round(h * 10) / 10;
  return ['interpolate', ['linear'], ['elevation'], at(look.floor), rgba(a), at(look.floor + depth * 0.5), rgba(a * 0.45), at(look.floor + depth), rgba(0)];
}

/** The flat profile, a lid. One even tone from the floor (in `groundColor` there, when given) to
 *  `soft` metres under the top (the floor tone at `groundOpacity` when given), thinning to 35% of itself at the ink line (to nothing without one), then the ink line
 *  `edgeWidth` metres of height wide ending at the top, clear 0.5 m above. Heights in real metres above the sea (the
 *  color-relief reads the elevation data, not the exaggerated terrain), rounded to 0.1 m and strictly ascending. */
export function lidExpression(look: Pick<ValleyMistLook, 'floor' | 'depth' | 'opacity' | 'density'> & Partial<Pick<ValleyMistLook, 'soft' | 'edge' | 'edgeWidth' | 'groundColor' | 'groundOpacity'>>, color: string): unknown[] {
  const tone = parseHex(color) ?? [255, 255, 255];
  const low = (look.groundColor && parseHex(look.groundColor)) || tone;
  const ink = look.edge ? parseHex(look.edge) : null;
  const a = Math.min(0.95, Math.max(0, look.opacity * Math.max(0, look.density ?? 1)));
  const aLow = low !== tone && (look.groundOpacity ?? -1) >= 0 ? Math.min(0.95, look.groundOpacity!) : a;
  const depth = Math.max(4, look.depth);
  const w = ink ? Math.min(depth / 4, Math.max(0.5, look.edgeWidth ?? 3)) : 0;
  const soft = Math.min(depth - w - 1, Math.max(0.5, look.soft ?? 20));
  const rgba = (c: number[], x: number) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.round(x * 1000) / 1000})`;
  const at = (h: number) => Math.round(h * 10) / 10;
  const top = look.floor + depth;
  const stops: unknown[] = [at(look.floor), rgba(low, aLow), at(top - w - soft), rgba(tone, a)];
  if (ink) stops.push(at(top - w - 0.2), rgba(tone, a * 0.35), at(top - w), rgba(ink, 0.9), at(top), rgba(ink, 0.9), at(top + 0.5), rgba(ink, 0));
  else stops.push(at(top), rgba(tone, 0));
  return ['interpolate', ['linear'], ['elevation'], ...stops];
}
