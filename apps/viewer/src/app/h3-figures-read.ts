// The H3 figures of a point's place (core/h3-figures.ts) and its division polygon (core/h3-divisions.ts), from the files of OUR data
// host only, by range requests, when a point's card opens (a click). One lazy chunk with the `loc` path; the first screen does not
// load it, and `h3-js` is loaded by the reader only now.
//
// Nothing is asked of a file the registry does not serve (no request leaves the browser); a file that is served but not on the host
// yet answers 404, and the card says "not in data" (core/h3-view.ts). The base of the files is VITE_GLOBAL_BASE like the other
// global files (core/layer-cascade/global-sources.ts), else the registry's `planetBase`.
import { globalBase } from '../core/layer-cascade/global-sources';
import { GLOBAL_REGISTRY, type PlanetEntry } from '../core/layer-cascade/resolve';
import type { PlanetResolution } from '../core/layer-cascade/planet';
import { DivisionsReader, type FoundDivision } from '../core/h3-divisions';
import { cellRing, H3Reader, type H3Area, type H3Files, type H3Point } from '../core/h3-figures';
import { heldLoc, putLocPlace } from '../core/loc-open';
import { locPlace, type LocPlace } from '../core/loc-place';

export const H3_LAYERS = { ccby: 'h3-ccby', odbl: 'h3-odbl' } as const;
export const DIVISIONS_SET = 'overture-divisions-v1';

const urlOf = (e: { url: string }, resolved?: string): string | null => {
  if (/^https?:/.test(e.url)) return e.url;
  if (typeof import.meta.env.VITE_GLOBAL_BASE === 'string' && import.meta.env.VITE_GLOBAL_BASE.trim()) return globalBase() + e.url.replace(/^\//, '');
  return resolved ?? null;
};

/** The two H3 files a point's place resolved to (null = not served: nothing is asked). */
export function h3Files(layers: PlanetResolution[]): H3Files {
  const f = (layer: string) => {
    const r = layers.find((x) => x.layer === layer);
    if (!r || r.source !== 'planet' || r.kind !== 'h3-pmtiles') return null;
    const e = GLOBAL_REGISTRY.layers[layer]?.planet?.find((x) => x.set === r.set);
    return e ? urlOf(e, r.url) : r.url;
  };
  return { ccby: f(H3_LAYERS.ccby), odbl: f(H3_LAYERS.odbl) };
}

/** The credits of the H3 files, as the registry holds them (the on-screen text of tools/catalog/global-data/attribution.json). */
export function h3Credits(): { text: string; url: string | null }[] {
  return Object.values(H3_LAYERS).map((k) => GLOBAL_REGISTRY.layers[k]?.planet?.[0]).filter((e): e is PlanetEntry => !!e).map((e) => ({ text: e.citation, url: e.sourceUrl ?? null }));
}

const readers = new Map<string, H3Reader>();
const readerFor = (f: H3Files) => { const k = `${f.ccby}|${f.odbl}`; let r = readers.get(k); if (!r) readers.set(k, (r = new H3Reader(f))); return r; };

export interface H3Result { point: H3Point; area: { name: string; data: H3Area } | null; hexes: GeoJSON.FeatureCollection | null }

/** The figures of a point's place: the cell, and the whole area when its boundary is a real division. Never throws. */
export async function readH3(lp: LocPlace, reader?: H3Reader): Promise<H3Result> {
  const r = reader ?? readerFor(h3Files(lp.layers));
  const point = await r.point(lp.loc.lat, lp.loc.lon);
  let area: H3Result['area'] = null;
  if (point.status === 'ok' && lp.boundary.kind === 'admin') {
    area = { name: lp.boundary.name ?? lp.place.name.en, data: await r.area(lp.boundary.geometry) };
  }
  let hexes: H3Result['hexes'] = null;
  if (point.main) {
    const cells = [point.main, ...point.neighbours];
    hexes = { type: 'FeatureCollection', features: await Promise.all(cells.map(async (c, i) => ({ type: 'Feature' as const, properties: { main: i === 0, id: c.id }, geometry: { type: 'Polygon' as const, coordinates: [await cellRing(c.id)] } }))) };
  }
  return { point, area, hexes };
}

// ---- the division polygon of a point ----

const divisionReaders = new Map<string, DivisionsReader>();
const tried = new Set<string>();

/** The division entry of the registry when it is served (null = not on the host yet: nothing is asked). */
export function divisionsUrl(): string | null {
  const e = GLOBAL_REGISTRY.layers['admin-boundary']?.planet?.find((x) => x.set === DIVISIONS_SET);
  if (!e || !e.served) return null;
  if (/^https?:/.test(e.url)) return e.url;
  const base = typeof import.meta.env.VITE_GLOBAL_BASE === 'string' && import.meta.env.VITE_GLOBAL_BASE.trim() ? globalBase() : (GLOBAL_REGISTRY.planetBase ?? '');
  return base ? base + e.url.replace(/^\//, '') : null;
}

/** Finds the division that holds a held point and puts its place again with that polygon as its boundary (once per point). */
export async function resolveBoundary(id: string, reader?: Pick<DivisionsReader, 'find'>): Promise<FoundDivision | null> {
  const h = heldLoc(id);
  if (!h || h.lp.boundary.kind === 'admin' || tried.has(id)) return null;
  const url = reader ? 'injected' : divisionsUrl();
  if (!url) return null;
  tried.add(id);
  let rd = reader;
  if (!rd) { rd = divisionReaders.get(url) ?? new DivisionsReader(url); divisionReaders.set(url, rd as DivisionsReader); }
  const found = await rd.find(h.lp.loc.lat, h.lp.loc.lon);
  const now = heldLoc(id);
  if (!found || !now) return null;
  putLocPlace(locPlace(now.lp.loc, now.lp.nearest, { boundary: found.boundary }), { nearest: now.nearest });
  return found;
}
