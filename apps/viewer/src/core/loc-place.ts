// The place of a point that has none. A Place made in memory from a point and, when there is one, the nearest named
// town: its centre, camera, bbox, the boundary slot (a real administrative polygon when one is given, else a 2 km
// circle NAMED as a circle) and its sources, which come only from the planet cascade of the registry
// (core/layer-cascade/planet.ts). It is never written to places/, never sent anywhere, and holds no figure of its
// own (null over wrong): the same point gives the same place on any machine. Pure: no fetch, no clock, no random.
import type { Credit, Lang, Place } from './types';
import { locOf, locText, type Loc } from './loc-link';
import { locId, placeAt } from './loc-id';
// The id helpers and placeAt live in ./loc-id.ts (M4: the first screen reads them without the code of this module).
export { isLocId, locFromId, locId, LOC_PREFIX, placeAt } from './loc-id';
import { OVERTURE_ATTRIBUTION } from './loc-buildings';
import { GLOBAL_REGISTRY, type PlanetEntry, type Registry, type Tier } from './layer-cascade/resolve';
import { resolvePlanet, type PlanetOpts, type PlanetResolution } from './layer-cascade/planet';
import { planetCreditKey, planetSources } from './layer-cascade/planet-sources';
import { nameWithAdmin1 } from './town-labels';

/** The nearest named town, as the spatial index answers (core/loc-point.ts `nearestPlace`, track M1). Read
 *  structurally: any object with these fields fits. The distance is computed here, never taken on trust. */
export interface LocNearest { name: string; lat: number; lon: number; country?: string; admin1?: string; population?: number | null; geonameid?: number | null;
  /** The nearest town, when another place of the same county has the same name (core/near-town.ts): "Epureni, near Bârlad". */
  town?: string | null }

type Position = [number, number];
export type LocGeometry = { type: 'Polygon'; coordinates: Position[][] } | { type: 'MultiPolygon'; coordinates: Position[][][] };
/** A real boundary handed in by whoever read it: the polygon and the registry set it came from (`admin-boundary`). */
export interface LocBoundaryInput { geometry: LocGeometry; set: string; name?: string }

export type LocBoundary =
  | { kind: 'admin'; set: string; credit: string; name: string | null; geometry: LocGeometry; label: Record<Lang, string>; citation: string; license: string; tier: Tier; sourceUrl: string | null }
  | { kind: 'circle'; radiusKm: number; geometry: { type: 'Polygon'; coordinates: Position[][] }; label: Record<Lang, string>;
      /** Why it is a circle: no boundary was given, the set is not in the registry, or the polygon does not hold the point. */
      why: 'no-boundary' | 'unknown-set' | 'point-outside' };

export interface LocPlace {
  place: Place; loc: Loc;
  /** The nearest town when it is within LOC_NEAR_KM, and how far; else null (the place is named by its coordinates). */
  nearest: LocNearest | null; nearestKm: number | null;
  boundary: LocBoundary;
  /** Every layer of the registry for this point: shown or missing, with the reason (the layer list reads this). */
  layers: PlanetResolution[];
  /** The time zone of a bare point is not known: `place.timezone` is UTC as a placeholder, never shown as local time.
   *  `solarOffsetMin` is the local mean solar time's offset from UTC (4 minutes per degree of longitude). */
  timezoneKnown: false; solarOffsetMin: number;
}

export const LOC_RADIUS_KM = 2;
export const LOC_NEAR_KM = 15;
/** 2D by default (no pitch): the first map of a bare point draws no 3D. Zoom 13 holds the 2 km circle on a phone. */
export const LOC_CAMERA = { zoom: 13, pitch: 0, bearing: 0 } as const;
/** The public fallback theme (core/config.ts FALLBACK_THEME; a test keeps them equal). */
export const LOC_THEME = 'civic';
export const LOC_BOUNDARY_LAYER = 'admin-boundary';
/** The layer a point's place offers and opens with, by registry layer: the land cover (ESA WorldCover, the planet
 *  file), what shows what is there, when its file is served for the point. The module is the First tour's own
 *  (core/loc-story.ts LOC_STORY_MODULES; a test keeps them equal). A build that does not carry the module opens with no
 *  layer, as before (app/loc-view.tsx openPoint keeps only the usable ones). */
export const LOC_OPEN_MODULES: Readonly<Record<string, string>> = { landcover: 'acoperire' };
export const GEONAMES_CREDIT: Credit = { text: 'Place names: GeoNames (geonames.org)', license: 'CC BY 4.0', url: 'https://www.geonames.org/', tier: 'A', name: 'GeoNames' };

const CIRCLE_LABEL: Record<Lang, string> = {
  en: `the area around the point, radius ${LOC_RADIUS_KM} km, not an administrative boundary`,
  ro: `zona din jurul punctului, raza ${LOC_RADIUS_KM} km, nu limita administrativă`,
};

const RAD = Math.PI / 180;
/** Great-circle distance, km (haversine, mean Earth radius 6371.0088 km). */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The circle round a point as a closed ring (lon, lat), `steps` sides; near a pole its width is capped, not wrapped. */
export function circleRing(loc: Loc, radiusKm = LOC_RADIUS_KM, steps = 64): Position[] {
  const dLat = radiusKm / 110.574;
  const dLon = Math.min(180, radiusKm / (111.32 * Math.max(0.01, Math.cos(loc.lat * RAD))));
  const ring: Position[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    ring.push([Number(Math.max(-180, Math.min(180, loc.lon + dLon * Math.cos(a))).toFixed(6)), Number(Math.max(-90, Math.min(90, loc.lat + dLat * Math.sin(a))).toFixed(6))]);
  }
  ring.push(ring[0]);
  return ring;
}

const outerRings = (g: LocGeometry): Position[][][] => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
function inRing(ring: Position[], lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Whether the polygon holds the point (holes respected). */
export function geometryHolds(g: LocGeometry, loc: Loc): boolean {
  return outerRings(g).some((poly) => poly.length > 0 && inRing(poly[0], loc.lon, loc.lat) && !poly.slice(1).some((hole) => inRing(hole, loc.lon, loc.lat)));
}
function bboxOf(g: LocGeometry): [number, number, number, number] {
  let w = 180, s = 90, e = -180, n = -90;
  for (const poly of outerRings(g)) for (const [x, y] of poly[0] ?? []) { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; }
  return [w, s, e, n];
}
const validGeometry = (g: LocGeometry | undefined): g is LocGeometry =>
  !!g && (g.type === 'Polygon' || g.type === 'MultiPolygon') && outerRings(g).length > 0 && outerRings(g).every((poly) => Array.isArray(poly[0]) && poly[0].length >= 4 && poly[0].every((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])));

/** The boundary slot: the real polygon when one is given, comes from a set of the registry and holds the point; else
 *  the 2 km circle, named as a circle, with the reason. */
export function locBoundary(loc: Loc, given?: LocBoundaryInput | null, registry: Registry = GLOBAL_REGISTRY): LocBoundary {
  const circle = (why: Extract<LocBoundary, { kind: 'circle' }>['why']): LocBoundary => ({ kind: 'circle', radiusKm: LOC_RADIUS_KM, geometry: { type: 'Polygon', coordinates: [circleRing(loc)] }, label: CIRCLE_LABEL, why });
  if (!given || !validGeometry(given.geometry)) return circle('no-boundary');
  const entry: PlanetEntry | undefined = registry.layers[LOC_BOUNDARY_LAYER]?.planet?.find((e) => e.set === given.set);
  if (!entry) return circle('unknown-set');
  if (!geometryHolds(given.geometry, loc)) return circle('point-outside');
  const name = given.name?.trim() || null;
  return { kind: 'admin', set: entry.set, credit: entry.credit, name, geometry: given.geometry, citation: entry.citation, license: entry.license, tier: entry.tier, sourceUrl: entry.sourceUrl ?? null,
    label: { en: `administrative boundary${name ? ` of ${name}` : ''} (${entry.name})`, ro: `limita administrativă${name ? `: ${name}` : ''} (${entry.name})` } };
}

export interface LocPlaceOpts extends PlanetOpts { boundary?: LocBoundaryInput | null }

/** The synthetic place of a point. `nearest` is the spatial index's answer or null; farther than LOC_NEAR_KM it is not used. */
export function locPlace(loc: Loc, nearest: LocNearest | null, opts: LocPlaceOpts = {}): LocPlace {
  const registry = opts.registry ?? GLOBAL_REGISTRY;
  const at = locOf(loc.lat, loc.lon);
  if (!at) throw new Error(`not a point on the globe: ${loc.lat}, ${loc.lon}`);
  const km = nearest && typeof nearest.name === 'string' && nearest.name.trim() && Number.isFinite(nearest.lat) && Number.isFinite(nearest.lon) ? distanceKm(at, nearest) : null;
  const near = nearest && km !== null && km <= LOC_NEAR_KM ? nearest : null;
  const boundary = locBoundary(at, opts.boundary, registry);
  const layers = resolvePlanet({ ...opts, registry, at });
  const { sources, credits } = planetSources(layers);
  if (near) credits.geonames = GEONAMES_CREDIT;
  if (boundary.kind === 'admin') credits[planetCreditKey(boundary)] = { text: boundary.citation, license: boundary.license, tier: boundary.tier, ...(boundary.sourceUrl ? { url: boundary.sourceUrl } : {}) };
  // the one wording Overture's attribution page asks for (OSM and Esri Community Maps), shared with the buildings layer
  if (credits['planet:overture']) credits['planet:overture'] = { ...credits['planet:overture'], text: OVERTURE_ATTRIBUTION };
  // the county beside the town's name in Romania ("Epureni, Vaslui", the search's rows say the same, core/town-labels.ts),
  // and the nearest town when the county has two places of that name ("Epureni, near Bârlad, Vaslui")
  const name = (lang: Lang) => (near ? nameWithAdmin1(near.name.trim(), near.country, near.admin1, near.town, lang) : locText(at));
  const [w, s, e, n] = bboxOf(boundary.geometry);
  const place: Place = {
    id: locId(at), type: 'zona', name: { en: name('en'), ro: name('ro') }, country: near?.country ?? '',
    center: [at.lon, at.lat], bbox: [w, s, e, n], camera: { ...LOC_CAMERA }, timezone: 'UTC', subunits: [], visible: false,
    sources, modules: Object.entries(LOC_OPEN_MODULES).filter(([layer]) => !!sources[layer]).map(([, id]) => id), defaultTheme: LOC_THEME, credits,
  };
  return { place, loc: at, nearest: near, nearestKm: near && km !== null ? Number(km.toFixed(1)) : null, boundary, layers, timezoneKnown: false, solarOffsetMin: Math.round(at.lon * 4) };
}

/** What a point opens: the real place when it falls inside one, else the synthetic place. */
export function openLoc<P extends { id: string; type?: string; bbox: [number, number, number, number] }>(loc: Loc, places: readonly P[], nearest: LocNearest | null, opts: LocPlaceOpts = {}): { kind: 'place'; id: string } | { kind: 'loc'; loc: LocPlace } {
  const hit = placeAt(loc, places);
  return hit ? { kind: 'place', id: hit.id } : { kind: 'loc', loc: locPlace(loc, nearest, opts) };
}
