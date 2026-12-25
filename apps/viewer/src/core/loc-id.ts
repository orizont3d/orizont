// The id of a point's place and the published place that holds a point. Pure and small: the first screen reads these
// (core/initial-state.ts) without the code that builds a synthetic place (core/loc-place.ts re-exports them, its API
// unchanged).
import { locOf, type Loc } from './loc-link';

export const LOC_PREFIX = 'loc-';

/** "loc-n46.7712-e23.5923": the id of a point's place (safe in a link, a DOM id and a file name; never a folder of places/). */
export function locId(loc: Loc): string {
  return `${LOC_PREFIX}${loc.lat < 0 ? 's' : 'n'}${Math.abs(loc.lat).toFixed(4)}-${loc.lon < 0 ? 'w' : 'e'}${Math.abs(loc.lon).toFixed(4)}`;
}
export const isLocId = (id: string | null | undefined): boolean => !!id && locFromId(id) !== null;
export function locFromId(id: string): Loc | null {
  const m = /^loc-([ns])(\d{1,2}\.\d{4})-([ew])(\d{1,3}\.\d{4})$/.exec(id);
  return m ? locOf((m[1] === 's' ? -1 : 1) * Number(m[2]), (m[3] === 'w' ? -1 : 1) * Number(m[4])) : null;
}

/** A published place that holds the point: a town or a commune whose box contains it (the smallest when several do).
 *  Zones and countries never catch a point: their boxes are not a place's extent. */
export function placeAt<P extends { id: string; type?: string; bbox: [number, number, number, number] }>(loc: Loc, places: readonly P[]): P | null {
  let best: P | null = null, area = Infinity;
  for (const p of places) {
    if (p.type !== 'oras' && p.type !== 'comuna') continue;
    const [w, s, e, n] = p.bbox;
    if (loc.lon < w || loc.lon > e || loc.lat < s || loc.lat > n) continue;
    const a = (e - w) * (n - s);
    if (a < area) { area = a; best = p; }
  }
  return best;
}
