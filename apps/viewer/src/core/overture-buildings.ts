// Overture's own buildings file (`_global/overture-buildings-v1/planet.pmtiles`, release 2026-11-18.0, mirrored
// unchanged to the prod data host) as a map layer for a point's place: the footprints OpenStreetMap does not have.
// PURE: the filter, the height and the words; app/loc-view.tsx draws it.
//
// The cascade of buildings: the place's own file or the base map's OpenStreetMap buildings first (always drawn by the base map);
// then these footprints where OpenStreetMap has none; else nothing ("not in data"). No double drawing: a feature is SKIPPED when
// its geometry comes from OpenStreetMap (`@geometry_source`), or when its `sources` text names the OpenStreetMap dataset at all:
// either way the base map already draws that building from the same OSM record. What is left are the footprints detected from
// imagery or taken from another open dataset where OpenStreetMap has no building (Overture itself drops an imagery footprint that
// overlaps an OSM one). A building OSM gained after the 2026-11-01 snapshot Overture was cut from can still be drawn twice;
// that is the one known residue.
//
// Heights: Overture's `height` when it holds one, else `num_floors` x 3.2 m, else UNKNOWN_H (9 m) drawn and SAID ("height
// unknown, drawn at 9 m"): never a number we cannot name.
import { UNKNOWN_H } from './building-look';
import type { Lang } from './types';

export const OVERTURE_BUILDINGS_LAYER = 'buildings-overture';
export const OVERTURE_SOURCE_LAYER = 'building';
/** Metres a floor counts for (the same as the pipeline's LEVEL_HEIGHT_M and core/loc-buildings.ts). */
export const FLOOR_M = 3.2;
const OSM = 'OpenStreetMap';

/** MapLibre filter: keeps the footprints the base map does NOT draw already. */
export const OVERTURE_NOT_OSM_FILTER: unknown[] = ['all',
  ['!=', ['coalesce', ['get', '@geometry_source'], ''], OSM],
  ['!', ['in', `"dataset":"${OSM}"`, ['coalesce', ['get', 'sources'], '']]],
  ['!=', ['coalesce', ['get', 'is_underground'], false], true],
];

/** MapLibre: the extrusion height, the building's own height, else its floors x 3.2 m, else 9 m. */
export const OVERTURE_HEIGHT_EXPR: unknown[] = ['case',
  ['all', ['has', 'height'], ['>', ['to-number', ['get', 'height'], 0], 0]], ['to-number', ['get', 'height']],
  ['all', ['has', 'num_floors'], ['>', ['to-number', ['get', 'num_floors'], 0], 0]], ['*', ['to-number', ['get', 'num_floors']], FLOOR_M],
  UNKNOWN_H,
];

export interface OvertureProps { [k: string]: unknown; height?: unknown; num_floors?: unknown; '@height_source'?: unknown; '@geometry_source'?: unknown; sources?: unknown }
export interface OvertureHeight { h: number; known: boolean; kind: 'height' | 'floors' | 'unknown'; label: string }
const pos = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** The height of a building as drawn and as said (the card and the a11y list use the label). */
export function overtureHeight(p: OvertureProps, lang: Lang): OvertureHeight {
  const ro = lang === 'ro';
  const num = (v: number) => { const r = Math.round(v * 10) / 10; return ro ? String(r).replace('.', ',') : String(r); };
  const by = typeof p['@height_source'] === 'string' && p['@height_source'] ? p['@height_source'] : null;
  const h = pos(p.height), f = pos(p.num_floors);
  if (h !== null) return { h, known: true, kind: 'height', label: `${num(h)} m${by ? (ro ? `, din ${by}` : `, from ${by}`) : ''}` };
  if (f !== null) return { h: f * FLOOR_M, known: true, kind: 'floors', label: ro ? `${num(f)} etaje x ${num(FLOOR_M)} m = ${num(f * FLOOR_M)} m` : `${num(f)} floors x ${num(FLOOR_M)} m = ${num(f * FLOOR_M)} m` };
  return { h: UNKNOWN_H, known: false, kind: 'unknown', label: ro ? `înălțime necunoscută, desenată la ${UNKNOWN_H} m` : `height unknown, drawn at ${UNKNOWN_H} m` };
}

/** Whether a feature is one the base map already draws (the filter above, in code, for tests and for a click on a feature). */
export function drawnByBasemap(p: OvertureProps): boolean {
  if (p['@geometry_source'] === OSM) return true;
  return typeof p.sources === 'string' && p.sources.includes(`"dataset":"${OSM}"`);
}

/** The words under the layer: how it relates to the base map, in one place. */
export const OVERTURE_NOTE: Record<Lang, string> = {
  en: 'Footprints OpenStreetMap does not have (from imagery and open datasets, via Overture Maps), drawn from map zoom 14. Where OpenStreetMap has the building, the base map draws it and this layer does not. A height is Overture\'s height, else floors x 3.2 m, else "height unknown, drawn at 9 m".',
  ro: 'Amprente pe care OpenStreetMap nu le are (din imagini și seturi deschise, prin Overture Maps), desenate de la zoom 14. Unde OpenStreetMap are clădirea, o desenează harta de bază, nu acest strat. Înălțimea e cea din Overture, altfel etajele x 3,2 m, altfel "înălțime necunoscută, desenată la 9 m".',
};
