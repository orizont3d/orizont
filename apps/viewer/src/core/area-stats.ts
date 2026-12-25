// Statistics for an area: a neighbourhood picked from the list (its numbers from subunits-stats.json) or an area drawn
// on the map (recomputed here from the same 100 m cells the pipeline used, services-cells.json): for each of the three
// dedicated service maps how many places, residents per one and the median walk to the nearest. The method is the
// pipeline's, step by step (pipeline/sources/service_areas.py): residents in integer tenths, the median weighted by
// residents, Python's rounding (half to even), null past the cap or without residents.
import type { FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';

export const SERVICE_CATS = ['health', 'schools', 'culture'] as const;
export type ServiceCat = (typeof SERVICE_CATS)[number];

/** services-cells.json: the residents' cells inside the place; minutes null past the cap. */
export interface ServicesCells { cap_min: number; lon: number[]; lat: number[]; pop: number[]; health: (number | null)[]; schools: (number | null)[]; culture: (number | null)[] }

export interface CatRow { cat: ServiceCat; n: number; per: number | null; walkMin: number | null }
export interface AreaResult { residents: number | null; rows: CatRow[] }

/** Python's round(x, digits) for the values here: half to even. */
export function roundHalfEven(x: number, digits = 0): number {
  const k = 10 ** -digits;
  const q = digits >= 0 ? x * 10 ** digits : x / k;
  const f = Math.floor(q), d = q - f;
  const r = d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1);
  return digits >= 0 ? r / 10 ** digits : r * k;
}

/** The value under which half of the weight lies (numpy searchsorted on the cumulative sum); Infinity counts. */
export function weightedMedian(values: number[], weights: number[]): number | null {
  const pairs = values.map((v, i) => [v, weights[i]] as const).filter(([, w]) => w > 0).sort((a, b) => a[0] - b[0]);
  if (!pairs.length) return null;
  const total = pairs.reduce((a, [, w]) => a + w, 0);
  let c = 0;
  for (const [v, w] of pairs) { c += w; if (c >= total / 2) return v; }
  return pairs[pairs.length - 1][0];
}

/** One category in one area, as the pipeline's unit_summary. `tenths` are the residents in integer tenths. */
export function catSummary(cat: ServiceCat, n: number, residents: number | null, minutes: number[], tenths: number[], cap: number): CatRow {
  const per = residents && n ? roundHalfEven(residents / n, -1) : null;
  const med = residents ? weightedMedian(minutes, tenths) : null;
  const walkMin = med === null || !Number.isFinite(med) || med > cap ? null : roundHalfEven(med);
  return { cat, n, per, walkMin };
}

function inRing(x: number, y: number, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Point in a (multi)polygon, holes respected. */
export function inPolygon(x: number, y: number, g: Polygon | MultiPolygon): boolean {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.some(([outer, ...holes]) => inRing(x, y, outer) && !holes.some((h) => inRing(x, y, h)));
}

/** A drawn area: the places inside it and the residents' cells whose centre falls inside it. */
export function areaStats(area: Polygon | MultiPolygon, places: FeatureCollection, cells: ServicesCells): AreaResult {
  const idx: number[] = [];
  for (let i = 0; i < cells.lon.length; i++) if (inPolygon(cells.lon[i], cells.lat[i], area)) idx.push(i);
  const tenths = idx.map((i) => Math.round(cells.pop[i] * 10));
  const sum = tenths.reduce((a, b) => a + b, 0);
  const residents = idx.length && sum ? sum / 10 : null;
  const counts: Record<ServiceCat, number> = { health: 0, schools: 0, culture: 0 };
  for (const f of places.features) {
    const cat = f.properties?.cat as ServiceCat | undefined;
    if (!cat || !(cat in counts) || f.geometry.type !== 'Point') continue;
    const [x, y] = f.geometry.coordinates;
    if (inPolygon(x, y, area)) counts[cat] += 1;
  }
  return {
    residents: residents === null ? null : roundHalfEven(residents, -1),
    rows: SERVICE_CATS.map((c) => catSummary(c, counts[c], residents, idx.map((i) => cells[c][i] ?? Infinity), tenths, cells.cap_min)),
  };
}

/** A neighbourhood from the list: its numbers as the pipeline wrote them into subunits-stats.json. */
export function unitResult(metrics: Record<string, number | null> | undefined): AreaResult | null {
  if (!metrics || !SERVICE_CATS.some((c) => `${c}_n` in metrics)) return null;
  return {
    residents: metrics.residents_est ?? null,
    rows: SERVICE_CATS.map((c) => ({ cat: c, n: metrics[`${c}_n`] ?? 0, per: metrics[`${c}_per`] ?? null, walkMin: metrics[`${c}_walk_min`] ?? null })),
  };
}

/** Square kilometres of a drawn polygon (spherical excess on a 6371 km Earth; small areas). */
export function areaKm2(g: Polygon): number {
  const R = 6371, rad = Math.PI / 180;
  let s = 0;
  const ring = g.coordinates[0];
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
    s += (x2 - x1) * rad * (2 + Math.sin(y1 * rad) + Math.sin(y2 * rad));
  }
  return Math.abs((s * R * R) / 2);
}
