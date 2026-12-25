// The nearest town to a place, to tell apart two places of the same name in the same county, the way people say it:
// "Epureni, near Bârlad" and "Epureni, near Huși". From the GeoNames rows the app already reads for a point (the 1
// degree cells, core/loc-point.ts, CC BY 4.0, credit "GeoNames"), so nothing new is asked of anyone.
//
// A town: a GeoNames row of 10,000 people or more. GeoNames has no "town" class and the pipeline documents no threshold;
// 10,000 is the population a Romanian town needs by law (Law 351/2001, the minimum indicators of a town) and the lower
// bound of GeoNames' own cities10000 file, so the hint names a place people know. Within 60 km, else no hint at all
// ("null over wrong"). The cells read: the 2 x 2 nearest the place (four at most), which reach at least 0.5 degree each
// way; only when the town found is farther than they surely reach are the other cells of the 60 km circle read.
import { cellOf, cellsAround, loadCell, type CellRow } from './loc-point';
import { metres } from './route';
import { foldText } from './street-search';
import { loadShard, shardKey, type NameRow } from './name-index';

export const TOWN_MIN_POP = 10_000;
export const TOWN_NEAR_KM = 60;

export interface NearTown { name: string; geonameid: number; km: number; population: number }
/** The place a hint is for: its name (a town of the same name is no hint), its GeoNames id when known, and its country
 *  (the town is one of the same country: a village by the Prut is "near Huși", not near a town across the border). */
export interface TownOf { name: string; lat: number; lon: number; geonameid?: number | null; country?: string }

/** Romanian names with the comma-below letters (GeoNames still writes "Huşi" with a cedilla); other countries untouched. */
export const roLetters = (name: string, country?: string): string =>
  (country === 'RO' ? name.replace(/ş/g, 'ș').replace(/Ş/g, 'Ș').replace(/ţ/g, 'ț').replace(/Ţ/g, 'Ț') : name);

const normLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;

/** The nearest town of the rows within `maxKm` of the place, in its country, not the place itself nor one of its name;
 *  null when none.
 *  A tie (the same metre) goes to the larger town, then to the lower id. */
export function pickTown(rows: readonly CellRow[], of: TownOf, maxKm = TOWN_NEAR_KM): NearTown | null {
  const own = foldText(of.name);
  let best: NearTown | null = null, bm = Infinity;
  for (const r of rows) {
    if (!(r[5] >= TOWN_MIN_POP) || (of.geonameid != null && r[0] === of.geonameid) || foldText(r[1]) === own) continue;
    if (of.country && r[7] !== of.country) continue;
    if (!Number.isFinite(r[3]) || !Number.isFinite(r[4])) continue;
    const m = Math.round(metres([of.lon, of.lat], [r[4], r[3]]));
    if (m > maxKm * 1000) continue;
    if (!best || m < bm || (m === bm && (r[5] > best.population || (r[5] === best.population && r[0] < best.geonameid)))) {
      bm = m;
      best = { name: roLetters(r[1], r[7]), geonameid: r[0], km: 0, population: r[5] };
    }
  }
  if (best) best.km = bm / 1000;
  return best;
}

/** The 2 x 2 cells nearest a point (its own and the neighbours toward its nearer edges) and how far from the point they
 *  surely reach, in km (the nearest edge of the block, at the block's latitude farthest from the equator). */
export function townBlock(lat: number, lon: number): { cells: [number, number][]; sureKm: number } {
  const [la, lo] = cellOf(lat, lon);
  const x = normLon(lon);
  const r0 = Math.max(-90, Math.min(88, lat - la < 0.5 ? la - 1 : la));
  const c0 = x - lo < 0.5 ? lo - 1 : lo;
  const cells: [number, number][] = [];
  for (const a of [r0, r0 + 1]) for (const b of [c0, c0 + 1]) cells.push([a, normLon(b)]);
  const dLat = Math.min(lat - r0, r0 + 2 - lat) * 111.32;
  const far = Math.min(90, Math.max(Math.abs(r0), Math.abs(r0 + 2)));
  const dLon = Math.min(x - c0, c0 + 2 - x) * 111.32 * Math.cos((far * Math.PI) / 180);
  return { cells, sureKm: Math.max(0, Math.min(dLat, dLon)) };
}

const key = ([a, b]: [number, number]) => `${a}_${b}`;

/** The nearest town within 60 km of a place, from the GeoNames cells (read once, loc-point.ts loadCell), or null. */
export async function nearestTown(of: TownOf, url: (path: string) => string, fetcher: typeof fetch = fetch): Promise<NearTown | null> {
  if (!Number.isFinite(of.lat) || !Number.isFinite(of.lon) || Math.abs(of.lat) > 90) return null;
  const { cells, sureKm } = townBlock(of.lat, of.lon);
  const read = (list: [number, number][]) => Promise.all(list.map(([a, b]) => loadCell(a, b, url, fetcher))).then((f) => f.flat());
  const first = await read(cells);
  const t = pickTown(first, of);
  if (t ? t.km <= sureKm : sureKm >= TOWN_NEAR_KM) return t;
  // a nearer town (or the only one) may stand in a cell not read yet: the rest of the cells the 60 km circle reaches
  const seen = new Set(cells.map(key));
  const rest = cellsAround(of.lat, of.lon, TOWN_NEAR_KM).filter((c) => !seen.has(key(c)));
  return rest.length ? pickTown([...first, ...(await read(rest))], of) : t;
}

/** A place as the point's nearest named place (loc-point.ts NearPlace): enough to look for its twins. */
export interface TwinOf extends TownOf { country: string; admin1: string }

/** Whether the name index (the key file of the name) has another place of the same name in the same country and
 *  first-level division: then the name alone, with its county, does not say which place it is. */
export function hasTwin(rows: readonly NameRow[], of: TwinOf): boolean {
  const own = foldText(of.name);
  return rows.some((r) => foldText(r[0]) === own && r[2] === of.country && r[3] === of.admin1 &&
    (typeof r[7] === 'number' && of.geonameid != null ? r[7] !== of.geonameid : metres([of.lon, of.lat], [r[5], r[4]]) > 1000));
}

/** The point's header hint: the nearest town when the place has a twin in its county, else null (also when the index or
 *  a cell cannot be read: no hint rather than a wrong one). */
export async function twinTown(of: TwinOf, url: (path: string) => string, fetcher: typeof fetch = fetch): Promise<string | null> {
  try {
    const key = shardKey(of.name);
    if (!key || !hasTwin(await loadShard(key, url, fetcher), of)) return null;
    return (await nearestTown(of, url, fetcher))?.name ?? null;
  } catch {
    return null;
  }
}

/** The word of the hint: "near Bârlad" / "lângă Bârlad". */
export const NEAR_WORD = { en: 'near', ro: 'lângă' } as const;
