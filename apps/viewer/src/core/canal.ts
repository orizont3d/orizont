// The canal as one route west to east, read from data/<place>/canal.geojson (the pipeline writes the LineStrings in
// order with `hidden` true where OpenStreetMap maps a tunnel / culvert / cover, and the two ends as Points `intake`
// / `outfall`). Pure parts first (the route, its covered stretches in metres along it, the one a cut line crosses);
// the file itself is fetched once a place and kept, so the map's layer and the clip's overlay read the same route.
// Nothing here knows a depth: the route is a line on the surface.
import { dataUrl, listedFile } from '@orizont3d/data/data';
import { sectionPlane, signedDistance, type P2 } from './section-plane';

export type LngLat = [number, number];

export interface CanalFeature {
  geometry: { type: string; coordinates: unknown };
  properties: { kind?: string; hidden?: boolean; order?: number; z_m?: number } | null;
}

export interface CanalRoute {
  /** The whole mapped route, west to east, the joints between its pieces written once. */
  points: LngLat[];
  /** Metres along the route at every point (flat earth), and the whole length. */
  along: number[]; length: number;
  /** The covered stretches, west to east: metres from / to along the route. */
  hidden: [number, number][];
  /** The two ends as the file marks them; null when it does not. */
  intake: LngLat | null; outfall: LngLat | null;
}

const M_LAT = 111_320;
const metres = (a: LngLat, b: LngLat): P2 => [(b[0] - a[0]) * M_LAT * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * M_LAT];

/** The route from the file's features; null when it holds no line. */
export function canalRoute(features: CanalFeature[]): CanalRoute | null {
  const lines = features.filter((f) => f.geometry?.type === 'LineString' && (f.properties?.kind ?? 'canal') === 'canal' && Array.isArray(f.geometry.coordinates) && (f.geometry.coordinates as unknown[]).length > 1)
    .sort((a, b) => (a.properties?.order ?? 0) - (b.properties?.order ?? 0));
  if (!lines.length) return null;
  const points: LngLat[] = [], along: number[] = [], hidden: [number, number][] = [];
  for (const f of lines) {
    const from = along.length ? along[along.length - 1] : 0;
    for (const c of f.geometry.coordinates as number[][]) {
      const p: LngLat = [c[0], c[1]], last = points[points.length - 1];
      if (!last) { points.push(p); along.push(0); continue; }
      const d = Math.hypot(...metres(last, p));
      if (d < 1e-6) continue;   // the joint: the next piece starts where the last one ended
      points.push(p); along.push(along[along.length - 1] + d);
    }
    if (f.properties?.hidden) hidden.push([from, along[along.length - 1]]);
  }
  const end = (kind: string): LngLat | null => { const f = features.find((x) => x.geometry?.type === 'Point' && x.properties?.kind === kind), c = f?.geometry.coordinates as number[] | undefined; return c && c.length > 1 ? [c[0], c[1]] : null; };
  return { points, along, length: along[along.length - 1], hidden, intake: end('intake'), outfall: end('outfall') };
}

/** The place `d` metres along the route (clamped to its ends). */
export function pointAlong(route: Pick<CanalRoute, 'points' | 'along'>, d: number): LngLat {
  const { points, along } = route;
  if (d <= 0) return points[0];
  for (let i = 1; i < points.length; i++) if (along[i] >= d) { const k = (d - along[i - 1]) / (along[i] - along[i - 1] || 1); return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * k, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k]; }
  return points[points.length - 1];
}

/** The route's points from `from` to `to` metres along it, both ends cut exactly. */
export function stretch(route: Pick<CanalRoute, 'points' | 'along'>, from: number, to: number): LngLat[] {
  const out: LngLat[] = [pointAlong(route, from)];
  route.points.forEach((p, i) => { if (route.along[i] > from && route.along[i] < to) out.push(p); });
  out.push(pointAlong(route, to));
  return out;
}

/** Which covered stretch (its index in `hidden`, west to east, the order of the manifest's `piece_m`) the cut line
 *  crosses within its own span; -1 when it crosses none. */
export function crossedPiece(route: CanalRoute, line: [LngLat, LngLat]): number {
  const o = line[0], pl = sectionPlane([0, 0], metres(o, line[1]));
  if (!pl) return -1;
  const m = route.points.map((p) => metres(o, p));
  for (let i = 0; i + 1 < m.length; i++) {
    const da = signedDistance(pl, m[i]), db = signedDistance(pl, m[i + 1]);
    if ((da > 0) === (db > 0) || da === db) continue;
    const k = da / (da - db), x = m[i][0] + (m[i + 1][0] - m[i][0]) * k, y = m[i][1] + (m[i + 1][1] - m[i][1]) * k;
    const on = x * pl.dir[0] + y * pl.dir[1];
    if (on < 0 || on > pl.length) continue;
    const d = route.along[i] + (route.along[i + 1] - route.along[i]) * k;
    const at = route.hidden.findIndex(([a, b]) => d >= a && d <= b);
    if (at >= 0) return at;
  }
  return -1;
}

// The file, once a place: null while it loads and when the place has none ("null over wrong": no route, nothing drawn).
const routes = new Map<string, CanalRoute | null>(), asked = new Map<string, Promise<CanalRoute | null>>();

export function loadCanal(placeId: string): Promise<CanalRoute | null> {
  let p = asked.get(placeId);
  if (!p) {
    // a place whose manifest does not list a canal has none: not asked for (no 404 in the console)
    if (listedFile(placeId, 'canal.geojson') === false) { routes.set(placeId, null); return Promise.resolve(null); }
    p = fetch(dataUrl(`data/${placeId}/canal.geojson`)).then((r) => (r.ok ? r.json() : null))
      .then((g: { features?: CanalFeature[] } | null) => (g?.features ? canalRoute(g.features) : null)).catch(() => null)
      .then((route) => { routes.set(placeId, route); return route; });
    asked.set(placeId, p);
  }
  return p;
}

/** The place's route if it is in already; asks for it otherwise (the next frame may have it). */
export function canalOf(placeId: string): CanalRoute | null {
  if (!asked.has(placeId) && typeof fetch === 'function') void loadCanal(placeId);
  return routes.get(placeId) ?? null;
}
