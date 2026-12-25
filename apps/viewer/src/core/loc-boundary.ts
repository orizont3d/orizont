// The real boundary of an arbitrary point for the `loc` planet mode: the smallest administrative polygon that contains
// it, from our Overture divisions PMTiles (pipeline/overture_heights.py, layer `divisions`, z0-z12), else a 2 km
// circle that SAYS it is a circle and names what it is around. PURE: no fetch, no map. Only imported behind the `loc`
// flag (OFF by default).
//
// Interface for M2:
//   candidates = the `divisions` features around the point (e.g. the decoded z10-z12 tile that holds it, or
//                map.querySourceFeatures(src, { sourceLayer: 'divisions' })), as GeoJSON in lon / lat. A polygon cut by
//                tile edges arrives in parts sharing one `id`: any part that holds the point counts.
//   nearest    = the GeoNames place M1 / loc-point found (or null: then the circle is named by its coordinates).
//   const b = locBoundary([lon, lat], candidates, nearest, lang);
//   b.kind === 'admin'  -> draw the division across tiles with the filter b.filter on the same source; b.label says
//                          its name and kind ("Cluj-Napoca, locality (Overture divisions)").
//   b.kind === 'circle' -> draw b.geometry (64 vertices) and show b.label ("Area within 2 km of ..., not an
//                          administrative boundary").
// Properties per feature: id (Overture division id), name, subtype (country | dependency | region | county |
// localadmin | locality), admin_level?, country?, region?.
import type { Lang } from './types';

export type Position = [number, number];
type Ring = Position[];
export interface DivisionGeometry { type: 'Polygon' | 'MultiPolygon'; coordinates: Ring[] | Ring[][] }
export interface DivisionFeature { type?: 'Feature'; geometry: DivisionGeometry; properties: { id?: unknown; name?: unknown; subtype?: unknown; admin_level?: unknown; country?: unknown } }
export interface NearestPlace { name: string; distanceKm?: number }

/** Smallest first. A point only inside a region or a country is not given that as "its" boundary (a county at most,
 *  by default): it gets the named circle, which is more honest at the scale of the map. */
export const ADMIN_ORDER = ['locality', 'localadmin', 'county', 'region', 'dependency', 'country'] as const;
export type AdminSubtype = (typeof ADMIN_ORDER)[number];
export const CIRCLE_RADIUS_M = 2000;

export type LocBoundary =
  | { kind: 'admin'; id: string; name: string; subtype: AdminSubtype; label: string; filter: ['==', ['get', 'id'], string]; geometry: { type: 'MultiPolygon'; coordinates: Ring[][] }; source: 'Overture divisions' }
  | { kind: 'circle'; name: string | null; label: string; radiusM: number; center: Position; geometry: { type: 'Polygon'; coordinates: Ring[] } };

/** Even-odd ray casting on one ring (lon / lat as a plane: fine at the size of an admin polygon's edges). */
function inRing([x, y]: Position, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const polygonsOf = (g: DivisionGeometry): Ring[][] => (g.type === 'Polygon' ? [g.coordinates as Ring[]] : (g.coordinates as Ring[][]));

/** Inside the outer ring and in none of its holes. */
export const polygonContains = (p: Position, poly: Ring[]): boolean => poly.length > 0 && inRing(p, poly[0]) && !poly.slice(1).some((h) => inRing(p, h));

const ringArea = (r: Ring): number => Math.abs(r.reduce((a, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return a + x * y2 - x2 * y; }, 0)) / 2;

// Neutral words, not Overture's subtype names: in Romania Overture's `county` is the UAT (comuna / oras / municipiu,
// all typed "commune") and its `region` is the judet, so "county" would be wrong.
const LABEL: Record<AdminSubtype, { en: string; ro: string }> = {
  locality: { en: 'locality', ro: 'localitate' }, localadmin: { en: 'administrative unit', ro: 'unitate administrativă' },
  county: { en: 'administrative unit', ro: 'unitate administrativă' }, region: { en: 'region', ro: 'regiune' }, dependency: { en: 'dependency', ro: 'teritoriu dependent' }, country: { en: 'country', ro: 'țară' },
};

/** A circle of `radiusM` around the point, `n` vertices, on the sphere (closed ring, counter-clockwise). */
export function circlePolygon([lon, lat]: Position, radiusM = CIRCLE_RADIUS_M, n = 64): Ring {
  const R = 6371008.8, d = radiusM / R, la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  const ring: Ring = [];
  for (let i = 0; i <= n; i++) {
    const b = (2 * Math.PI * (i % n)) / n;
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    ring.push([Math.round(((lo2 * 180) / Math.PI) * 1e6) / 1e6, Math.round(((la2 * 180) / Math.PI) * 1e6) / 1e6]);
  }
  return ring;
}

const fmt = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(4)}° ${v >= 0 ? pos : neg}`;

/** The boundary for the point: the smallest containing admin division up to `maxSubtype`, else the named circle. */
export function locBoundary(point: Position, candidates: readonly DivisionFeature[], nearest: NearestPlace | null, lang: Lang, maxSubtype: AdminSubtype = 'county'): LocBoundary {
  const ro = lang === 'ro';
  const maxRank = ADMIN_ORDER.indexOf(maxSubtype);
  let best: { id: string; name: string; subtype: AdminSubtype; rank: number; area: number } | null = null;
  for (const f of candidates) {
    const { id, name, subtype } = f.properties ?? {};
    const rank = ADMIN_ORDER.indexOf(subtype as AdminSubtype);
    if (typeof id !== 'string' || !id || typeof name !== 'string' || !name || rank < 0 || rank > maxRank || !f.geometry) continue;
    for (const poly of polygonsOf(f.geometry)) {
      if (!polygonContains(point, poly)) continue;
      const area = ringArea(poly[0]);
      if (!best || rank < best.rank || (rank === best.rank && (area < best.area || (area === best.area && id < best.id)))) best = { id, name, subtype: subtype as AdminSubtype, rank, area };
    }
  }
  if (best) {
    const b = best;
    const parts = candidates.filter((f) => f.properties?.id === b.id).flatMap((f) => polygonsOf(f.geometry));
    return {
      kind: 'admin', id: b.id, name: b.name, subtype: b.subtype, source: 'Overture divisions',
      label: `${b.name}, ${LABEL[b.subtype][ro ? 'ro' : 'en']} (Overture divisions)`,
      filter: ['==', ['get', 'id'], b.id], geometry: { type: 'MultiPolygon', coordinates: parts },
    };
  }
  const km = CIRCLE_RADIUS_M / 1000;
  // The circle is around the POINT; the GeoNames place only names where it is (it may be kilometres away).
  const coords = `${fmt(point[1], 'N', 'S')}, ${fmt(point[0], 'E', 'W')}`;
  const label = ro
    ? `Zona de ${km} km din jurul punctului ${nearest ? `de lângă ${nearest.name}` : coords} (nu e o limită administrativă)`
    : `Area within ${km} km of the point ${nearest ? `near ${nearest.name}` : coords} (not an administrative boundary)`;
  return { kind: 'circle', name: nearest?.name ?? null, label, radiusM: CIRCLE_RADIUS_M, center: point, geometry: { type: 'Polygon', coordinates: [circlePolygon(point)] } };
}
