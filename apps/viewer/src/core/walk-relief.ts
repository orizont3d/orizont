// The data are the pipeline's samples (pipeline/sources/food_access.py: `walk_min`, the residents' mean modeled walk
// in each small area, data/<place>/food-access.geojson). Here only their CENTERS are used, as point samples. The
// method, stated in the step's key and in fx.tasteRelief: a Gaussian-weighted mean of the samples (a kernel
// smoother; `sigma` m), so a value on the surface is always between the samples around it: nothing is invented and
// nothing is extrapolated. Where the samples' own weight (the coverage: 1 at a lone sample's center) is under
// `coverage`, the surface is not painted: places with no residents, or with no sample, stay paper, not a class.
// With sigma 110 m (a third of the samples' spacing, about 330 m) a sample keeps most of its own value at its own
// center, two neighbors still join into one surface, and a lone sample is painted out to 130 m.
// What the smoothing does and does not do: it rounds the bands' edges (they are not measured edges), and it can pull
// a sample's value toward its neighbors'; the chart's shares come from the pipeline's own figures, not from here.
// Pure: no map, no clock, no random.
import { TASTE_WALK } from './taste-palette';
import type { TasteGrid } from './taste-relief';

export interface WalkSample { lng: number; lat: number; min: number }
export const WALK_RELIEF = {
  /** The smoothing: the standard deviation of the Gaussian weights (m). */
  sigma: 110,
  /** The samples' weight under which nothing is painted. */
  coverage: 0.5,
  /** Minutes at which a band ends: 0-5, 5-10, 10-15, over 15 (the pipeline's bands, the chart's categories). */
  breaks: [5, 10, 15] as number[],
  ramp: [...TASTE_WALK] as string[],
};

const step01 = (lo: number, hi: number, x: number) => { const t = Math.min(1, Math.max(0, (x - lo) / Math.max(1e-9, hi - lo))); return t * t * (3 - 2 * t); };

/** The samples of a food-access file: one per feature with a finite `walk_min`, at the mean of its outline's corners
 *  (a small convex area: its center). A feature without the value (nobody lives there) gives no sample. */
export function walkSamples(fc: unknown): WalkSample[] {
  const feats = (fc as { features?: unknown[] } | null | undefined)?.features;
  if (!Array.isArray(feats)) return [];
  const out: WalkSample[] = [];
  for (const f of feats as { geometry?: { type?: string; coordinates?: unknown }; properties?: Record<string, unknown> | null }[]) {
    const min = f?.properties?.walk_min;
    if (typeof min !== 'number' || !Number.isFinite(min)) continue;
    const g = f.geometry, ring = (g?.type === 'Polygon' ? (g.coordinates as number[][][])[0] : g?.type === 'MultiPolygon' ? (g.coordinates as number[][][][])[0]?.[0] : null);
    if (!ring || ring.length < 4) continue;
    const pts = ring.slice(0, -1);
    out.push({ lng: pts.reduce((a, p) => a + p[0], 0) / pts.length, lat: pts.reduce((a, p) => a + p[1], 0) / pts.length, min });
  }
  return out;
}

/** The field on a regular grid: `v` the weighted mean of the minutes, `mask` the coverage (painted where it reaches
 *  `maskLevel`), `z` the terraces (m): the first one rises where the coverage does, one more at each band's end, so
 *  farther from food stands taller, up to `height`. Null with no sample. */
export function walkField(samples: WalkSample[], look: { cell: number; sigma: number; height: number; breaks: readonly number[]; coverage?: number }): TasteGrid | null {
  const pts = samples.filter((p) => p && Number.isFinite(p.lng) && Number.isFinite(p.lat) && Number.isFinite(p.min));
  if (!pts.length) return null;
  let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
  for (const p of pts) { w = Math.min(w, p.lng); e = Math.max(e, p.lng); s = Math.min(s, p.lat); n = Math.max(n, p.lat); }
  const ky = 110574, kx = 111320 * Math.cos((((s + n) / 2) * Math.PI) / 180), { cell, sigma } = look, pad = 4 * sigma, level = look.coverage ?? WALK_RELIEF.coverage;
  const cols = Math.ceil(((e - w) * kx + 2 * pad) / cell) + 1, rows = Math.ceil(((n - s) * ky + 2 * pad) / cell) + 1;
  const origin: [number, number] = [w - pad / kx, s - pad / ky];
  const sum = new Float32Array(cols * rows), mask = new Float32Array(cols * rows);
  const reach = Math.ceil(pad / cell), inv = 1 / (2 * sigma * sigma);
  for (const p of pts) {
    const px = (p.lng - origin[0]) * kx, py = (p.lat - origin[1]) * ky, cx = Math.round(px / cell), cy = Math.round(py / cell);
    for (let y = Math.max(0, cy - reach); y <= Math.min(rows - 1, cy + reach); y++) for (let x = Math.max(0, cx - reach); x <= Math.min(cols - 1, cx + reach); x++) {
      const dx = x * cell - px, dy = y * cell - py, k = Math.exp(-(dx * dx + dy * dy) * inv);
      mask[y * cols + x] += k; sum[y * cols + x] += k * p.min;
    }
  }
  const v = new Float32Array(cols * rows), z = new Float32Array(cols * rows), levels = look.breaks.length + 1;
  let max = 0, at = 0;
  for (let i = 0; i < v.length; i++) {
    if (mask[i] > 1e-6) v[i] = sum[i] / mask[i];
    if (mask[i] >= level && v[i] > max) { max = v[i]; at = i; }
    let t = 1;
    for (const b of look.breaks) t += step01(b, b * 1.06, v[i]);
    z[i] = (look.height * step01(level, level * 1.25, mask[i]) * t) / levels;
  }
  return { origin, kx, ky, cell, cols, rows, v, max, peak: [origin[0] + ((at % cols) * cell) / kx, origin[1] + (Math.floor(at / cols) * cell) / ky], places: pts.length, sigma, mask, maskLevel: level, z };
}

/** The band of a walk in minutes: 0 up to the first break, and so on. */
export function walkBand(min: number, breaks: readonly number[] = WALK_RELIEF.breaks): number {
  let k = 0;
  for (const b of breaks) if (min >= b) k += 1;
  return k;
}
