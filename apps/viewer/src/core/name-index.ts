// Place search by NAME over a static index, built by pipeline/geonames_index.py and served from our own data
// host in small files, one per two-letter key. Nothing is asked of a third party while typing; a key file is
// read once and kept. Diacritics and punctuation are ignored (Cluj / Cluj-Napoca, Târgu / Targu). Pure except
// `loadShard`.
import { foldText } from './street-search';

/** [name, asciiname ("" when equal), country, admin1, lat, lon, population, geonameid] */
export type NameRow = [string, string, string, string, number, number, number, number?];

export const NAME_CREDIT = 'GeoNames';
/** The key file a query reads: the first two characters of the folded query, spaces removed. null under 2 characters. */
export function shardKey(query: string): string | null {
  const k = foldText(query).replace(/ /g, '').slice(0, 2);
  return k.length === 2 ? k : null;
}

export interface NameHit { id: string; name: string; country: string; admin1: string; lng: number; lat: number; zoom: number; population: number; geonameid: number | null }

/** Rows of one key file that answer `query`: the name (or its ASCII form) starts with it, or a later word does. Larger first. */
export function searchRows(rows: NameRow[], query: string, max = 5): NameHit[] {
  const q = foldText(query);
  if (q.length < 2) return [];
  const scored: { r: NameRow; s: number }[] = [];
  for (const r of rows) {
    const f = [foldText(r[0]), r[1] ? foldText(r[1]) : ''];
    const s = f.some((x) => x.startsWith(q)) ? 0 : f.some((x) => x.includes(` ${q}`)) ? 1 : -1;
    if (s >= 0) scored.push({ r, s });
  }
  scored.sort((a, b) => a.s - b.s || b.r[6] - a.r[6] || a.r[0].localeCompare(b.r[0]));
  return scored.slice(0, max).map(({ r }) => ({ id: `gn/${r[2]}/${r[0]}/${r[4]},${r[5]}`, name: r[0], country: r[2], admin1: r[3], lat: r[4], lng: r[5], zoom: r[6] > 100000 ? 11 : r[6] > 10000 ? 12 : 13, population: r[6], geonameid: typeof r[7] === 'number' ? r[7] : null }));
}

/** A static index file's answer read as a list: an HTML page, or a body that is not a JSON array, is no such file.
 *  There is no file for an empty key or cell, and a static host that answers any unknown path with the app's page (the
 *  dev server, a Pages site without a 404 page) says 200 text/html instead of 404. That page is the missing file, so
 *  the list is empty, as with a 404. */
export async function readList<T>(r: Response): Promise<T[] | null> {
  if (/text\/html/i.test(r.headers.get('content-type') ?? '')) return null;
  let rows: unknown;
  try { rows = JSON.parse(await r.text()); } catch { return null; }
  return Array.isArray(rows) ? (rows as T[]) : null;
}

const cache = new Map<string, Promise<NameRow[]>>();
/** One key file, read once (a failed read is not kept, so a retry can succeed). Throws on a missing or broken file. */
export function loadShard(key: string, url: (path: string) => string, fetcher: typeof fetch = fetch): Promise<NameRow[]> {
  let p = cache.get(key);
  if (!p) {
    p = fetcher(url(`data/geonames/${key}.json`)).then(async (r) => {
      if (r.status === 404) return [] as NameRow[]; // no place starts with these letters
      if (!r.ok) throw new Error(`geonames/${key}.json: ${r.status}`);
      return (await readList<NameRow>(r)) ?? []; // the app's page in place of a missing file: none either
    });
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}
export const clearShardCache = () => cache.clear();

const KM = 111.32;
/** The nearest of our places (the ones with a story) within `maxKm` of a point, else null: a town with none has no map story yet. */
export function placeNear<P extends { id: string; center: [number, number] }>(lng: number, lat: number, places: P[], maxKm = 15): P | null {
  let best: P | null = null, bd = maxKm;
  for (const p of places) {
    const d = Math.hypot((p.center[0] - lng) * Math.cos((lat * Math.PI) / 180), p.center[1] - lat) * KM;
    if (d <= bd) { bd = d; best = p; }
  }
  return best;
}
