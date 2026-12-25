// "Click anywhere": the nearest named place to a point, from the SPATIAL GeoNames index (CC BY 4.0, credit
// "GeoNames"), and the ~100 m cell of a point, used for the story seed. The index is one small file per 1 degree cell,
// data/geonames/cells/<lat>_<lon>.json, built by pipeline/geonames_index.py --cells (the same rows and credit as the
// name index in name-index.ts). Pure except `loadCell`. No place within maxKm = null.
import { metres } from './route';
import { NAME_CREDIT, readList } from './name-index';

export { NAME_CREDIT };

/** [geonameid, name, asciiname ("" when equal), lat, lon, population, feature code, country, admin1] */
export type CellRow = [number, string, string, number, number, number, string, string, string];

export interface NearPlace { geonameid: number; name: string; asciiname: string; lat: number; lon: number; population: number; featureCode: string; country: string; admin1: string; km: number }

const KM_PER_DEG = 111.32;

/** The 1 degree cell of a point: floor of lat and lon; lon 180 is -180 (the same meridian), lat 90 falls in 89. */
export function cellOf(lat: number, lon: number): [number, number] {
  const lo = Math.floor(normLon(lon));
  return [Math.min(Math.floor(lat), 89), lo >= 180 ? -180 : lo];
}

/** The file of a cell, relative to the data host root. */
export const cellPath = (la: number, lo: number) => `data/geonames/cells/${la}_${lo}.json`;

/** Longitude in [-180, 180). */
function normLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** The cells the circle of `maxKm` around the point can reach: the 3x3 around the point's cell, minus the ones the circle
 *  cannot touch (usually one file, at most four). Longitude wraps over the antimeridian; latitude stops at the poles (no
 *  cell above 89 or below -90). Close to a pole the circle spans many degrees of longitude, so there it is a wider row. */
export function cellsAround(lat: number, lon: number, maxKm = 15): [number, number][] {
  const [la] = cellOf(lat, lon);
  const x = normLon(lon);
  const dLat = maxKm / KM_PER_DEG;
  const cosLat = Math.max(Math.cos((Math.min(Math.abs(lat) + dLat, 90) * Math.PI) / 180), 0.0001);
  const dLon = maxKm / (KM_PER_DEG * cosLat);
  const first = Math.floor(x - dLon), last = Math.floor(x + dLon);
  const out: [number, number][] = [];
  for (let a = Math.max(Math.floor(lat - dLat), -90, la - 1); a <= Math.min(Math.floor(lat + dLat), 89, la + 1); a++) {
    const seen = new Set<number>();
    for (let j = first; j <= Math.min(last, first + 359); j++) {
      const b = ((((j + 180) % 360) + 360) % 360) - 180;
      if (!seen.has(b)) { seen.add(b); out.push([a, b]); }
    }
  }
  return out;
}

/** The nearest row within `maxKm` of the point (haversine); a tie (the same metre) goes to the larger population, then to
 *  the lower id. null when none. */
export function pickNearest(rows: CellRow[], lat: number, lon: number, maxKm = 15): NearPlace | null {
  let best: NearPlace | null = null, bm = Infinity;
  for (const r of rows) {
    const m = Math.round(metres([lon, lat], [r[4], r[3]]));
    if (m > maxKm * 1000) continue;
    if (!best || m < bm || (m === bm && (r[5] > best.population || (r[5] === best.population && r[0] < best.geonameid)))) {
      bm = m;
      best = { geonameid: r[0], name: r[1], asciiname: r[2], lat: r[3], lon: r[4], population: r[5], featureCode: r[6], country: r[7], admin1: r[8], km: 0 };
    }
  }
  if (best) best.km = Math.round(bm) / 1000;
  return best;
}

const cache = new Map<string, Promise<CellRow[]>>();
/** One cell file, read once (a failed read is not kept). A 404, or the app's page in its place, is an empty cell (open
 *  sea, a desert, a forest with no named place); any other error throws. */
export function loadCell(la: number, lo: number, url: (path: string) => string, fetcher: typeof fetch = fetch): Promise<CellRow[]> {
  const key = `${la}_${lo}`;
  let p = cache.get(key);
  if (!p) {
    p = fetcher(url(cellPath(la, lo))).then(async (r) => {
      if (r.status === 404) return [] as CellRow[];
      if (!r.ok) throw new Error(`geonames/cells/${key}.json: ${r.status}`);
      return (await readList<CellRow>(r)) ?? [];
    });
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}
export const clearCellCache = () => cache.clear();

/** The nearest named place within `maxKm` (default 15) of a point, or null (open sea, no place near, a bad point). Reads the
 *  cells of the 3x3 around the point that the circle can reach: usually one file, at most four. */
export async function nearestPlace(lat: number, lon: number, url: (path: string) => string, maxKm = 15, fetcher: typeof fetch = fetch): Promise<NearPlace | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || maxKm <= 0) return null;
  const files = await Promise.all(cellsAround(lat, lon, maxKm).map(([a, b]) => loadCell(a, b, url, fetcher)));
  return pickNearest(files.flat(), lat, normLon(lon), maxKm);
}

/** The ~100 m cell of a point, for the story seed: latitude in steps of 0.001 degree (111 m), longitude in steps of the
 *  same ground width at that latitude (0.001 / cos, capped at 0.1 degree near the poles). The key is made of integers, so
 *  the same point gives the same key on every machine. lat/lon is the cell's centre. */
export function snapCell(lat: number, lon: number): { key: string; lat: number; lon: number } {
  const i = Math.round(lat * 1000);
  const la = i / 1000;
  const step = 0.001 / Math.max(Math.cos((la * Math.PI) / 180), 0.01);
  const j = Math.round(normLon(lon) / step);
  return { key: `${i}_${j}`, lat: la, lon: normLon(j * step) };
}
