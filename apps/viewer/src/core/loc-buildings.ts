// Overture buildings for the `loc` planet mode: a PURE adapter between our PMTiles (pipeline/overture_heights.py) and
// whatever draws them (M2: core/loc-place.ts and the cascade's "planet" mode). No fetch, no map, no React here. Only
// imported behind the `loc` flag (OFF by default).
//
// Interface for M2 (the contract of the tiles, layer `buildings`, z13-z14, one feature per Overture building): h
// number | absent metres, only when a step of the cascade gave one (null over wrong: never 9 in the data) h_src 'm' |
// 'l' | 'ua' | 'globfp' | 'unknown' which step gave it (LOC_HEIGHT_ORDER is the order) h_by string | absent the
// dataset Overture took the height or floors from ('OpenStreetMap' in Romania) fp 'osm' | 'ml' the footprint: mapped
// in OSM, or detected from imagery (Microsoft / Google, via Overture) Use: const src = locBuildingsSource(manifest,
// [lon, lat]); // null -> not cut here: keep the basemap's OSM buildings map.addSource(id, { type: 'vector', url:
// `pmtiles://${src.url}`, attribution: src.attribution }) paint 'fill-extrusion-height': LOC_HEIGHT_EXPR,
// 'fill-extrusion-color': locHeightColourExpr(colours) card / legend: locHeight(feature.properties, lang); credits:
// locBuildingsCredits(h_src counts of the place) Licence switches: a modeled step whose switch is off (3D-GloBFP
// today) gives no height here even when a tile carries one: the building is read, drawn and credited as "unknown" (9
// m, said so).
import { UNKNOWN_H } from './building-look';
import { LICENCE_SWITCHES, heightStepLicensed, offHeightSteps, type LicenceSwitches } from './licence-switches';
import type { Lang } from './types';

/** The cascade's order (the first that has a value wins); 'unknown' last, drawn at UNKNOWN_H (9 m) and said so. */
export const LOC_HEIGHT_ORDER = ['m', 'l', 'ua', 'globfp', 'unknown'] as const;
export type LocHeightSrc = (typeof LOC_HEIGHT_ORDER)[number];
export type LocHeightKind = 'measured' | 'estimated' | 'modeled' | 'unknown';

export interface LocBuildingProps { h?: unknown; h_src?: unknown; h_by?: unknown; fp?: unknown }
export interface LocHeight {
  /** The height to draw, metres: the building's own, else UNKNOWN_H. */
  h: number;
  /** False when `h` is the 9 m stand-in. */
  known: boolean;
  src: LocHeightSrc;
  kind: LocHeightKind;
  /** The source's tier (A-D) for the height value; null when there is no value. */
  tier: 'A' | 'C' | null;
  /** One line for the card and the a11y list, e.g. "12.5 m, OpenStreetMap height tag". */
  label: string;
}

const LEVEL_M = 3.2;   // pipeline/sources/buildings_common.py LEVEL_HEIGHT_M

const SRC: Record<LocHeightSrc, { kind: LocHeightKind; tier: 'A' | 'C' | null; en: string; ro: string }> = {
  m: { kind: 'measured', tier: 'A', en: '{by} height tag', ro: 'înălțimea din {by}' },
  l: { kind: 'estimated', tier: 'C', en: `{by} floors x ${LEVEL_M} m`, ro: `etajele din {by} x ${String(LEVEL_M).replace('.', ',')} m` },
  ua: { kind: 'modeled', tier: 'A', en: 'Urban Atlas Building Block Height 2021, block value (model)', ro: 'Urban Atlas Building Block Height 2021, valoarea blocului (model)' },
  globfp: { kind: 'modeled', tier: 'A', en: '3D-GloBFP, estimated per building (model)', ro: '3D-GloBFP, estimată pe clădire (model)' },
  unknown: { kind: 'unknown', tier: null, en: `height unknown, drawn at ${UNKNOWN_H} m`, ro: `înălțime necunoscută, desenată la ${UNKNOWN_H} m` },
};

const isSrc = (v: unknown): v is LocHeightSrc => typeof v === 'string' && (LOC_HEIGHT_ORDER as readonly string[]).includes(v);

/** The building's height as drawn and as said. A value without a known source, or a source without a value, is
 *  "unknown" (null over wrong): never a number we cannot name. A value from a step whose licence switch is off is
 *  "unknown" too (not shown, not credited). */
export function locHeight(p: LocBuildingProps, lang: Lang, sw: LicenceSwitches = LICENCE_SWITCHES): LocHeight {
  const value = typeof p.h === 'number' && Number.isFinite(p.h) && p.h > 0 ? p.h : null;
  const src: LocHeightSrc = value !== null && isSrc(p.h_src) && p.h_src !== 'unknown' && heightStepLicensed(p.h_src, sw) ? p.h_src : 'unknown';
  const s = SRC[src];
  const by = typeof p.h_by === 'string' && p.h_by ? p.h_by : 'OpenStreetMap';
  const text = s[lang === 'ro' ? 'ro' : 'en'].replace('{by}', by);
  if (src === 'unknown') return { h: UNKNOWN_H, known: false, src, kind: s.kind, tier: null, label: text };
  const m = Math.round((value as number) * 10) / 10;
  const num = lang === 'ro' ? String(m).replace('.', ',') : String(m);
  return { h: value as number, known: true, src, kind: s.kind, tier: s.tier, label: `${num} m, ${text}` };
}

/** MapLibre: the extrusion height, the building's own or 9 m; 9 m too where the height came from a step whose licence
 *  switch is off (the value in the tile is not drawn). */
export function locHeightExpr(sw: LicenceSwitches = LICENCE_SWITCHES): unknown[] {
  const own = ['coalesce', ['get', 'h'], UNKNOWN_H];
  const off = offHeightSteps(sw);
  return off.length ? ['case', ['in', ['coalesce', ['get', 'h_src'], 'unknown'], ['literal', off]], UNKNOWN_H, own] : own;
}
export const LOC_HEIGHT_EXPR = locHeightExpr();

/** MapLibre: a colour per cascade step (the legend's), `colours` keyed by LOC_HEIGHT_ORDER; a switched-off step takes
 *  the unknown colour. */
export function locHeightColourExpr(colours: Record<LocHeightSrc, string>, sw: LicenceSwitches = LICENCE_SWITCHES): unknown[] {
  return ['match', ['coalesce', ['get', 'h_src'], 'unknown'], ...LOC_HEIGHT_ORDER.slice(0, -1).filter((k) => heightStepLicensed(k, sw)).flatMap((k) => [k, colours[k]]), colours.unknown];
}

// --- where our files are ---------------------------------------------------------------------------------------------

/** One built file, as written in data/_global/overture-buildings.json (the pipeline's `overture-<name>.json` entries). */
export interface LocBuildingsFile { name: string; bbox: [number, number, number, number]; release: string; bytes: number; h_src_n: Partial<Record<LocHeightSrc, number>> }
export interface LocBuildingsManifest { base: string; files: LocBuildingsFile[] }
export interface LocBuildingsSource { url: string; sourceLayer: 'buildings'; minzoom: 13; maxzoom: 14; file: LocBuildingsFile; attribution: string }

// docs.overturemaps.org/attribution: the buildings theme asks for the OSM line and, for the 3,200 Esri footprints in
// the Cluj box, Esri's.
export const OVERTURE_ATTRIBUTION = '© OpenStreetMap contributors (ODbL), Overture Maps Foundation; Esri Community Maps contributors (CC BY 4.0)';

/** The file covering the point (west / south edges inclusive), or null: then the place keeps the basemap's OSM
 *  buildings and the layer says "not cut for this place yet". The first match wins (files must not overlap). */
export function locBuildingsSource(m: LocBuildingsManifest, [lon, lat]: [number, number]): LocBuildingsSource | null {
  const f = m.files.find((x) => lon >= x.bbox[0] && lon < x.bbox[2] && lat >= x.bbox[1] && lat < x.bbox[3]);
  if (!f) return null;
  return { url: `${m.base.replace(/\/$/, '')}/${f.name}.pmtiles`, sourceLayer: 'buildings', minzoom: 13, maxzoom: 14, file: f, attribution: OVERTURE_ATTRIBUTION };
}

const CREDIT: Partial<Record<LocHeightSrc, string>> = {
  ua: 'Contains modified Copernicus Land Monitoring Service information; Urban Atlas Building Block Height 2021, European Union',
  globfp: '3D-GloBFP: Che, Y. et al. (2024), Earth Syst. Sci. Data 16, 5357-5374, doi:10.5194/essd-16-5357-2024; data CC BY 4.0, doi:10.5281/zenodo.15487006',
};

/** The credit lines a place owes: Overture / OSM always, each modeled source only when some building took its height
 *  (the CC BY and Copernicus terms ask for the credit where the data is shown). Copied from buildings_common.py. */
export function locBuildingsCredits(counts: Partial<Record<LocHeightSrc, number>>, sw: LicenceSwitches = LICENCE_SWITCHES): string[] {
  return [OVERTURE_ATTRIBUTION, ...(['ua', 'globfp'] as const).filter((k) => heightStepLicensed(k, sw) && (counts[k] ?? 0) > 0).map((k) => CREDIT[k] as string)];
}

/** Shares per step in % (one decimal, summing to 100 by largest remainder), for the legend and the "what is known" line. */
export function locHeightShares(raw0: Partial<Record<LocHeightSrc, number>>, sw: LicenceSwitches = LICENCE_SWITCHES): Record<LocHeightSrc, number> {
  // a switched-off step's buildings are shown as unknown, so they count as unknown
  const counts: Partial<Record<LocHeightSrc, number>> = { ...raw0 };
  for (const k of offHeightSteps(sw)) { counts.unknown = (counts.unknown ?? 0) + (counts[k] ?? 0); counts[k] = 0; }
  const total = LOC_HEIGHT_ORDER.reduce((a, k) => a + (counts[k] ?? 0), 0);
  if (!total) return Object.fromEntries(LOC_HEIGHT_ORDER.map((k) => [k, 0])) as Record<LocHeightSrc, number>;
  const raw = LOC_HEIGHT_ORDER.map((k) => (1000 * (counts[k] ?? 0)) / total);
  const out = raw.map(Math.floor);
  const order = raw.map((v, i) => [v - out[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const missing = 1000 - out.reduce((a, b) => a + b, 0);
  for (let i = 0; i < missing; i++) out[order[i][1]]++;
  return Object.fromEntries(LOC_HEIGHT_ORDER.map((k, i) => [k, out[i] / 10])) as Record<LocHeightSrc, number>;
}
