// The paving as OpenStreetMap records it, drawn as a SUBTLE texture on the flat map: sett / cobblestone as a small
// staggered grid, paving stones as a larger square grid, gravel as speckle, asphalt and the rest plain. The marks are
// ONE neutral ink (never a data color), low in contrast, so they sit under any layer's colors and never compete with
// them. Tiles are pure bytes ('pav:<kind>:<rrggbb>', served by map/donut-icons.ts); what is not tagged stays 'unknown'
// and is drawn as a hairline, never as asphalt. The texture is illustrative; the surface is mapped
// (pipeline/sources/pavaj_osm.py).
import type { Theme } from './types';

export const PAV_PREFIX = 'pav:';
export const PAV_KINDS = ['sett', 'stones', 'gravel'] as const;
export type PavKind = (typeof PAV_KINDS)[number];
/** The classes of the pipeline (pavaj_osm.ORDER), in the legend's order. */
export const PAV_CLASSES = ['sett', 'paving_stones', 'gravel', 'asphalt', 'concrete', 'other', 'unknown'] as const;
export type PavClass = (typeof PAV_CLASSES)[number];
/** The class's tile kind; asphalt, concrete, other and unknown have none (plain). */
export const KIND_OF: Partial<Record<PavClass, PavKind>> = { sett: 'sett', paving_stones: 'stones', gravel: 'gravel' };

/** Tile sizes in tile pixels, drawn at 2x. A sett is small (a 4 px course), a slab larger (a 16 px square). */
export const PAV_SIZE: Record<PavKind, number> = { sett: 8, stones: 16, gravel: 16 };
export const PAV_PIXEL_RATIO = 2;
/** The strongest alpha of a mark: low, so the texture whispers. */
export const PAV_ALPHA = 0.5;
/** The layers' opacity on top of it. */
export const PAV_OPACITY = 0.7;

export interface PavImage { width: number; height: number; data: Uint8Array }

export const pavId = (kind: PavKind, hex: string) => `${PAV_PREFIX}${kind}:${hex.replace('#', '').toLowerCase()}`;

export function parsePav(id: string): { kind: PavKind; rgb: [number, number, number] } | null {
  const m = /^pav:(sett|stones|gravel):([0-9a-fA-F]{6})$/.exec(id);
  if (!m) return null;
  const h = m[2];
  return { kind: m[1] as PavKind, rgb: [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] };
}

/** A deterministic 0..1 hash of a pixel (no Math.random: the same bytes everywhere). */
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Coverage 0..1 of the pixel (x, y) of the tile of the kind. */
export function pavCoverage(kind: PavKind, x: number, y: number): number {
  if (kind === 'sett') {
    // courses 4 px high: a mortar line at the top of each course and a joint every 4 px, shifted by half on odd courses
    const row = Math.floor(y / 4), inRow = y % 4;
    const joint = ((x + (row % 2 ? 2 : 0)) % 4) === 0;
    return inRow === 0 || joint ? 1 : 0;
  }
  if (kind === 'stones') return x % 16 === 0 || y % 16 === 0 ? 1 : 0;
  return hash(x, y) < 0.14 ? 0.5 + 0.5 * hash(y, x) : 0;
}

export function pavTile(id: string): PavImage | null {
  const t = parsePav(id);
  if (!t) return null;
  const s = PAV_SIZE[t.kind], data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const a = Math.round(255 * PAV_ALPHA * pavCoverage(t.kind, x, y));
    if (!a) continue;
    const i = (y * s + x) * 4;
    data[i] = t.rgb[0]; data[i + 1] = t.rgb[1]; data[i + 2] = t.rgb[2]; data[i + 3] = a;
  }
  return { width: s, height: s, data };
}

/** The one neutral ink of the marks and the plain classes: a gray that follows the base's lightness, never a hue. */
export function pavInk(t: Pick<Theme, 'mode'>): string { return t.mode === 'dark' ? '#8a959b' : '#4a565c'; }

/** Grays for the distribution bar (neutral, lightness steps, no hue): the list beside it carries the names and numbers. */
export const PAV_GRAYS: Record<PavClass, string> = { sett: '#5b5750', paving_stones: '#78746c', gravel: '#948f86', asphalt: '#4a4f54', concrete: '#aeaaa2', other: '#c6c2ba', unknown: '#e4e2dd' };

/** Length of a line in metres (haversine), for the rows in view. */
export function lineMeters(coords: number[][]): number {
  let t = 0;
  for (let i = 1; i < coords.length; i++) {
    const [x1, y1] = coords[i - 1], [x2, y2] = coords[i];
    const p1 = (y1 * Math.PI) / 180, p2 = (y2 * Math.PI) / 180, dl = ((x2 - x1) * Math.PI) / 180;
    const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    t += 12742000 * Math.asin(Math.sqrt(a));
  }
  return t;
}
