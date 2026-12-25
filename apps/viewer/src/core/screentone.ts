// Screentone for the flat map layers: small seamless tiles (a 45 degree dot screen in three densities, a diagonal
// hatch) the map uses as `fill-pattern`, named 'tone:<kind>:<rrggbb>'. The halftone idea is the one the ink walls
// already use (three/city-shaders.ts INK_FRAG: a screen of dots whose size says the shade); here the screen is a tile,
// so MapLibre repeats it on parks, woods and "nothing recorded" areas with no shader pass. Pure and deterministic:
// every pixel's coverage is computed from its distance to the mark (no canvas), so the same bytes come out everywhere.

/** The id prefix of a screentone image the map draws on request (map/donut-icons.ts serveDonuts). */
export const TONE_PREFIX = 'tone:';
export const TONE_KINDS = ['dots-1', 'dots-2', 'dots-3', 'hatch'] as const;
export type ToneKind = (typeof TONE_KINDS)[number];

/** One tile is 8 CSS px, drawn at 2x (16 device px): registered with pixelRatio 2. */
export const TONE_TILE = 16;
export const TONE_PIXEL_RATIO = 2;
/** Dot radius in tile pixels for the three densities (two dots per tile, on a 45 degree lattice). */
export const DOT_RADIUS: Record<'dots-1' | 'dots-2' | 'dots-3', number> = { 'dots-1': 2, 'dots-2': 2.8, 'dots-3': 3.6 };
/** Half the hatch line's width in tile pixels (one line per tile diagonal, period 16 / sqrt 2). */
export const HATCH_HALF = 1.5;

export interface ToneImage { width: number; height: number; data: Uint8Array }

/** 'tone:dots-1:161616' and the like. */
export const toneId = (kind: ToneKind, hex: string) => `${TONE_PREFIX}${kind}:${hex.replace('#', '').toLowerCase()}`;

/** The kind and color of a screentone id; null for anything else. */
export function parseTone(id: string): { kind: ToneKind; rgb: [number, number, number] } | null {
  const m = /^tone:(dots-[123]|hatch):([0-9a-fA-F]{6})$/.exec(id);
  if (!m) return null;
  const h = m[2];
  return { kind: m[1] as ToneKind, rgb: [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] };
}

/** The share of a pixel (0..1) covered by a mark whose edge is `edge` pixels beyond the pixel's centre. */
const cover = (edge: number) => Math.min(1, Math.max(0, edge + 0.5));

/** Coverage (0..1) of the pixel (x, y) of a tile of the kind: transparent ground, marks in the ink. */
export function toneCoverage(kind: ToneKind, x: number, y: number): number {
  const s = TONE_TILE, cx = x + 0.5, cy = y + 0.5;
  if (kind === 'hatch') {
    // lines where x + y = s / 2 (mod s): the distance along the diagonal's normal, seamless on both axes
    const d = Math.abs((((cx + cy) % s) + s) % s - s / 2) / Math.SQRT2;
    return cover(HATCH_HALF - d);
  }
  let best = Infinity;
  for (const [px, py] of [[s / 4, s / 4], [(3 * s) / 4, (3 * s) / 4]]) {
    // the nearest copy of the dot, the tile wrapped on both axes
    const dx = Math.abs(cx - px), dy = Math.abs(cy - py);
    best = Math.min(best, Math.hypot(Math.min(dx, s - dx), Math.min(dy, s - dy)));
  }
  return cover(DOT_RADIUS[kind] - best);
}

/** The tile of a screentone id as RGBA bytes (straight alpha), or null when the id is not one. */
export function screentone(id: string): ToneImage | null {
  const t = parseTone(id);
  if (!t) return null;
  const s = TONE_TILE, data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const a = Math.round(255 * toneCoverage(t.kind, x, y)), i = (y * s + x) * 4;
    if (a === 0) continue;
    data[i] = t.rgb[0]; data[i + 1] = t.rgb[1]; data[i + 2] = t.rgb[2]; data[i + 3] = a;
  }
  return { width: s, height: s, data };
}

/** The share of the tile the ink covers (0..1): what the tone weighs as a flat tint. */
export function toneDensity(kind: ToneKind): number {
  let sum = 0;
  for (let y = 0; y < TONE_TILE; y++) for (let x = 0; x < TONE_TILE; x++) sum += toneCoverage(kind, x, y);
  return sum / (TONE_TILE * TONE_TILE);
}
