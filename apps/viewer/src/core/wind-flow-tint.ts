// "The wind carries the color" (version 2 of fx.windFlow): the places a smell is ASSUMED to come from, as fields a
// particle samples along its path. Pure: a field is built once from the emitters' geometry (local metres), and a
// particle's tint is a function of its path alone. Nothing here is a measurement, a concentration or a distance a
// smell travels: the sizes are the sketch sizes the smell modules already draw.
//
// The numbers, and where they come from (none is new):
// - flowers: the first ring 25 m (core/smell-rings.ts BASE_M.flowers), up to 5 rings (the intensity) = 125 m;
// - wood: the first contour 250 m, 3 contours = 750 m (pipeline/sources/smell_green.py ISO_BASE_M.wood, rings = 3);
// - waste: the first contour 450 m (BASE_M.waste, ISO_BASE_M.waste), 4 contours (ISO_RINGS) = 1800 m;
// - smog: no source in the data; it borrows the wood's sizes and is only drawn when a story passes it.
// Colors: the smell modules' data colors (Okabe-Ito: flowers #CC79A7, wood #009E73, waste #D55E00). On a LIGHT
// backdrop a thin line takes the darker variant, so its contrast with the paper stays at or over 3:1 (tested).
import type { WindEmitter, WindTintMode } from './wind-flow';

export type TintFamily = 'flowers' | 'wood' | 'waste' | 'smog';

export const TINT_FAMILIES: Record<TintFamily, { fill: string; line: string; reach: number; carry: number }> = {
  flowers: { fill: '#CC79A7', line: '#A84A7F', reach: 25, carry: 125 },
  wood: { fill: '#009E73', line: '#007A59', reach: 250, carry: 750 },
  waste: { fill: '#D55E00', line: '#B84E00', reach: 450, carry: 1800 },
  // A neutral gray-brown, chosen here (no data color): dark on paper, pale on a dark map.
  smog: { fill: '#B7A999', line: '#75695C', reach: 250, carry: 750 },
};

/** The neutral inks and halos of each backdrop, and the paper they were tested on. */
export const BACKDROPS = {
  light: { ink: '#2A2D33', halo: '#FFFDF6', paper: '#F3EEE4' },
  dark: { ink: '#F1EFE9', halo: '#0C0E12', paper: '#040E14' },
} as const;
export const MANGA = { ink: '#161616', paper: '#F6F1E7' } as const;

/** '#rgb' or '#rrggbb' as sRGB 0..1; null when it is not a hex color. */
export function hexRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** WCAG 2 relative luminance of a hex color. */
export function luminance(hex: string): number {
  const c = hexRgb(hex) ?? [0, 0, 0];
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
}
/** WCAG 2 contrast ratio of two hex colors (1..21). */
export function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The color an emitter tints with on a backdrop: its own, else its family's (the darker line variant on light). */
export function tintColor(e: Pick<WindEmitter, 'family' | 'color'>, backdrop: 'light' | 'dark'): string {
  if (e.color && hexRgb(e.color)) return e.color;
  const f = TINT_FAMILIES[e.family as TintFamily] ?? TINT_FAMILIES.smog;
  return backdrop === 'dark' ? f.fill : f.line;
}

/** An emitter with its geometry in the layer's local metres (x east, y north). */
export interface LocalEmitter {
  color: string; strength: number; reach: number; carry: number; ambient: boolean;
  points: [number, number][]; lines: [number, number][][];
  /** Polygons, each a list of rings (the first the outline, the rest holes). */
  polygons: [number, number][][][];
}

/** The numbers of an emitter: its own, else its family's; `carryAll` (the look's `carry`) over every family's. */
export function emitterNumbers(e: WindEmitter, backdrop: 'light' | 'dark', carryAll = 0, strengthAll = 1): Pick<LocalEmitter, 'color' | 'strength' | 'reach' | 'carry' | 'ambient'> {
  const f = TINT_FAMILIES[e.family as TintFamily] ?? TINT_FAMILIES.smog;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d);
  return {
    color: tintColor(e, backdrop), ambient: e.ambient === true,
    strength: Math.min(1, Math.max(0, (typeof e.strength === 'number' && Number.isFinite(e.strength) ? e.strength : 1) * strengthAll)),
    reach: num(e.reach, f.reach), carry: num(e.carry, carryAll > 0 ? carryAll : f.carry),
  };
}

/** One color's field: 0..1 on a grid over its emitters (plus `ambient` everywhere). */
export interface TintGroup {
  rgb: [number, number, number]; color: string; carry: number; reach: number; ambient: number;
  x0: number; y0: number; cell: number; cols: number; rows: number; data: Float32Array;
}
export interface TintField { groups: TintGroup[]; /** The smallest reach and the largest carry (m). */ minReach: number; maxCarry: number }

/** At most this many colors at once; the rest are left out (said in the report). */
export const TINT_MAX_GROUPS = 4;
const GRID_MAX = 512;

const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** The pick-up at `d` metres from an emitter of reach `R`: full to half the reach, none at the reach. */
export const pickUp = (d: number, reach: number) => 1 - smooth(0.5 * reach, reach, d);
/** What is left of a tint after `length` metres of path: 1 at the source, 0 from `carry` on, never rising. */
export const carryFade = (length: number, carry: number) => (carry > 0 ? 1 - smooth(0, carry, length) : 0);

function segDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** The fields of a list of emitters: one group per (color, reach, carry), each a grid over its geometry. */
export function buildTintField(emitters: LocalEmitter[]): TintField | null {
  const byKey = new Map<string, LocalEmitter[]>();
  for (const e of emitters) {
    if (!(e.strength > 0) || !hexRgb(e.color)) continue;
    const key = `${e.color.toLowerCase()}|${e.reach}|${e.carry}`;
    if (!byKey.has(key)) { if (byKey.size >= TINT_MAX_GROUPS) continue; byKey.set(key, []); }
    byKey.get(key)!.push(e);
  }
  const groups: TintGroup[] = [];
  for (const list of byKey.values()) {
    const { color, reach, carry } = list[0];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, ambient = 0;
    const grow = (p: [number, number]) => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; };
    for (const e of list) {
      if (e.ambient) ambient = Math.max(ambient, e.strength);
      e.points.forEach(grow); e.lines.forEach((l) => l.forEach(grow)); e.polygons.forEach((poly) => poly.forEach((r) => r.forEach(grow)));
    }
    const g: TintGroup = { rgb: hexRgb(color)!, color, carry, reach, ambient, x0: 0, y0: 0, cell: 1, cols: 0, rows: 0, data: new Float32Array(0) };
    if (Number.isFinite(x0)) {
      x0 -= reach; y0 -= reach; x1 += reach; y1 += reach;
      const cell = Math.max(reach / 2.5, (x1 - x0) / GRID_MAX, (y1 - y0) / GRID_MAX);
      const cols = Math.max(2, Math.ceil((x1 - x0) / cell) + 1), rows = Math.max(2, Math.ceil((y1 - y0) / cell) + 1), data = new Float32Array(cols * rows);
      const put = (c: number, r: number, v: number) => { const k = r * cols + c; if (v > data[k]) data[k] = v; };
      // A stamp along a segment (a point is a segment of no length): the grid nodes within the reach of it. A node
      // stands for its cell, so half a cell is forgiven: a small source on a coarse grid still marks a node.
      const stamp = (ax: number, ay: number, bx: number, by: number, strength: number) => {
        const R = reach + cell * 0.5;
        const c0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / cell)), c1 = Math.min(cols - 1, Math.ceil((Math.max(ax, bx) + R - x0) / cell));
        const r0 = Math.max(0, Math.floor((Math.min(ay, by) - R - y0) / cell)), r1 = Math.min(rows - 1, Math.ceil((Math.max(ay, by) + R - y0) / cell));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const d = Math.max(0, segDistance(x0 + c * cell, y0 + r * cell, ax, ay, bx, by) - cell * 0.5);
          if (d < reach) put(c, r, strength * pickUp(d, reach));
        }
      };
      for (const e of list) {
        for (const p of e.points) stamp(p[0], p[1], p[0], p[1], e.strength);
        for (const l of e.lines) for (let i = 0; i + 1 < l.length; i++) stamp(l[i][0], l[i][1], l[i + 1][0], l[i + 1][1], e.strength);
        for (const poly of e.polygons) {
          for (const ring of poly) for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; stamp(a[0], a[1], b[0], b[1], e.strength); }
          // The inside, even-odd over every ring (holes stay out), row by row.
          let py0 = Infinity, py1 = -Infinity;
          for (const p of poly[0] ?? []) { if (p[1] < py0) py0 = p[1]; if (p[1] > py1) py1 = p[1]; }
          const xs: number[] = [];
          for (let r = Math.max(0, Math.ceil((py0 - y0) / cell)); r <= Math.min(rows - 1, Math.floor((py1 - y0) / cell)); r++) {
            const y = y0 + r * cell; xs.length = 0;
            for (const ring of poly) for (let i = 0; i < ring.length; i++) {
              const a = ring[i], b = ring[(i + 1) % ring.length];
              if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
            }
            xs.sort((p, q) => p - q);
            for (let k = 0; k + 1 < xs.length; k += 2)
              for (let c = Math.max(0, Math.ceil((xs[k] - x0) / cell)); c <= Math.min(cols - 1, Math.floor((xs[k + 1] - x0) / cell)); c++) put(c, r, e.strength);
          }
        }
      }
      g.x0 = x0; g.y0 = y0; g.cell = cell; g.cols = cols; g.rows = rows; g.data = data;
    } else if (!(ambient > 0)) continue;
    groups.push(g);
  }
  if (!groups.length) return null;
  return { groups, minReach: Math.min(...groups.map((g) => g.reach)), maxCarry: Math.max(...groups.map((g) => g.carry)) };
}

/** A group's field at a point (local metres): 0..1, bilinear on its grid, never under its ambient share (`ambient`
 *  false leaves the ambient share out: only what a mapped geometry gives). */
export function sampleTint(g: TintGroup, x: number, y: number, ambient = true): number {
  const floor = ambient ? g.ambient : 0;
  if (!g.cols) return floor;
  const fx = (x - g.x0) / g.cell, fy = (y - g.y0) / g.cell;
  if (fx < 0 || fy < 0 || fx > g.cols - 1 || fy > g.rows - 1) return floor;
  const c = Math.min(g.cols - 2, Math.floor(fx)), r = Math.min(g.rows - 2, Math.floor(fy)), u = fx - c, v = fy - r, k = r * g.cols + c, d = g.data;
  const s = (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + g.cols] * (1 - u) + d[k + g.cols + 1] * u) * v;
  return s > floor ? s : floor;
}

/** The manga style's two strokes of one particle. `width`: the colored stroke's share of the ink's half width when it
 *  runs beside it; `gain`: its opacity per unit of tint; `gap`: the paper left between the two (px); `from`: the tint
 *  under which the 'beside' mode draws no colored stroke; `full`: the tint from which 'replace' draws no ink at all. */
export const TINT_STROKES = { width: 0.85, gain: 1.5, gap: 1.5, from: 0.02, full: 0.5 } as const;

/** What a particle with the tint `tint` (0..1) draws in the manga style. `ink` and `color` are the shares of the
 *  stroke's opacity the neutral and the colored stroke take, `width` the colored stroke's share of the ink's half
 *  width, `shift` its sideways offset from the particle's path (px). */
export interface TintStrokes { ink: number; color: number; width: number; shift: number }

/**
 * The strokes of a tinted particle. Pure and continuous in `tint`, so a line changes along its way without a jump.
 * - replace: the ink fades out as the tint rises and is gone from `TINT_STROKES.full` on; the colored stroke fades
 *   in by the same weight, moves from beside the ink onto the path and grows to the ink's own width (and so its
 *   taper). Without a tint: the ink alone, as everywhere else.
 * - beside: the ink keeps its opacity and the colored stroke runs parallel to it.
 * The layer draws exactly these numbers (three/wind-flow-layer.ts); nothing of it is computed in a shader.
 */
export function tintStrokes(mode: WindTintMode, tint: number, halfWidth: number, out: TintStrokes = { ink: 1, color: 0, width: 0, shift: 0 }): TintStrokes {
  const T = TINT_STROKES, w = Number.isFinite(tint) ? Math.min(1, Math.max(0, tint)) : 0;
  const beside = (width: number) => halfWidth * (1 + width) + T.gap;
  if (mode === 'beside') {
    const on = w > T.from;
    out.ink = 1; out.color = on ? Math.min(1, w * T.gain) : 0; out.width = on ? T.width : 0; out.shift = on ? beside(T.width) : 0;
    return out;
  }
  const k = smooth(0, T.full, w);
  out.ink = 1 - k; out.color = k; out.width = k > 0 ? T.width + (1 - T.width) * k : 0; out.shift = k > 0 ? beside(out.width) * (1 - k) : 0;
  return out;
}
