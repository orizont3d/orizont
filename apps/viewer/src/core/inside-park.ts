// On a step where a car park is a
// park (fx.parkGrow at its hero state, with dropStreets), the ways inside the park's footprint are dropped: its parking
// aisles (OpenMapTiles service=parking_aisle, mostly inside) and any other way with >= 90 % of its length inside (the
// car park's driveways, an internal 'minor'). The public roads along its edge stay: a point counts inside only when it
// lies more than `margin` metres in from the edge. Pure here; used by the street surface (three/street-surface-layer.ts),
// the cars' lanes (three/cars-layer.ts) and, as a MapLibre `within` filter, the basemap's lines (map/park-grow.ts).
// The park's own gravel alleys (core/park-alleys.ts, fx:park-alleys) are not transportation ways and stay.

export type Ring = [number, number][];
/** A polygon as its rings in lng / lat: the outer ring first, then its holes. */
export type ParkPolygon = Ring[];

export const PARK_DROP = { share: 0.9, aisleShare: 0.5, margin: 2, step: 2 } as const;

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);

/** The polygons of a GeoJSON (a FeatureCollection, a Feature or a geometry): Polygon and MultiPolygon. */
export function polygonsOf(g: unknown): ParkPolygon[] {
  const o = g as { type?: string; features?: unknown[]; geometry?: unknown; coordinates?: unknown; geometries?: unknown[] } | null;
  if (!o || typeof o !== 'object') return [];
  if (o.type === 'FeatureCollection') return (o.features ?? []).flatMap(polygonsOf);
  if (o.type === 'Feature') return polygonsOf(o.geometry);
  if (o.type === 'GeometryCollection') return (o.geometries ?? []).flatMap(polygonsOf);
  if (o.type === 'Polygon') return [o.coordinates as ParkPolygon];
  if (o.type === 'MultiPolygon') return o.coordinates as ParkPolygon[];
  return [];
}

function inRing(r: Ring, x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** The distance (m) from a point to a ring's edges. */
function ringDist(r: Ring, lng: number, lat: number): number {
  const kx = mLng(lat);
  let d = Infinity;
  for (let i = 1; i < r.length; i++) {
    const ax = (r[i - 1][0] - lng) * kx, ay = (r[i - 1][1] - lat) * M_LAT, bx = (r[i][0] - lng) * kx, by = (r[i][1] - lat) * M_LAT;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    d = Math.min(d, Math.hypot(ax + dx * u, ay + dy * u));
  }
  return d;
}

/** A point inside one of the polygons (out of its holes), more than `margin` metres in from every edge. */
export function inPark(lng: number, lat: number, polys: ParkPolygon[], margin: number = PARK_DROP.margin): boolean {
  for (const p of polys) {
    if (!p[0] || !inRing(p[0], lng, lat) || p.slice(1).some((h) => inRing(h, lng, lat))) continue;
    if (margin <= 0 || p.every((r) => ringDist(r, lng, lat) > margin)) return true;
  }
  return false;
}

/** The share (0..1) of a line's length inside the polygons (sampled every `step` metres, at the middle of each piece). */
export function insideShare(line: [number, number][], polys: ParkPolygon[], margin: number = PARK_DROP.margin, step: number = PARK_DROP.step): number {
  if (!polys.length || line.length < 2) return 0;
  let all = 0, inside = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    const len = Math.hypot((bx - ax) * mLng(ay), (by - ay) * M_LAT);
    if (!len) continue;
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      all += len / n;
      if (inPark(ax + (bx - ax) * u, ay + (by - ay) * u, polys, margin)) inside += len / n;
    }
  }
  return all ? inside / all : 0;
}

/** A way to drop on a step where the car park is a park: a parking aisle mostly inside, or any way with at least
 *  `share` of its length inside. A road along the edge (within `margin` of it) counts as outside. */
export function insidePark(road: { coords: [number, number][]; service?: string }, polys: ParkPolygon[], share: number = PARK_DROP.share): boolean {
  if (!polys.length) return false;
  const s = insideShare(road.coords, polys);
  return road.service === 'parking_aisle' ? s >= PARK_DROP.aisleShare : s >= share;
}

/** The bounding box of the polygons [w, s, e, n], to skip the ways far from them at once. */
export function parkBox(polys: ParkPolygon[]): [number, number, number, number] | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const p of polys) for (const [x, y] of p[0] ?? []) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return w <= e ? [w, s, e, n] : null;
}

/** The ways that stay: those not dropped by `insidePark` (a quick box test first). */
export function keepOutsidePark<T extends { coords: [number, number][]; service?: string }>(roads: T[], polys: ParkPolygon[], share: number = PARK_DROP.share): T[] {
  const box = parkBox(polys);
  if (!box) return roads;
  const near = (c: [number, number][]) => c.some(([x, y]) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]);
  return roads.filter((r) => !near(r.coords) || !insidePark(r, polys, share));
}

// The footprint in force now (set by map/park-grow.ts while a step shows the park), read by the layers that build
// streets; they build again when it changes.
let current: ParkPolygon[] = [];
let version = 0;
const listeners = new Set<() => void>();
export const parkFootprint = () => current;
export const parkFootprintVersion = () => version;
export function setParkFootprint(polys: ParkPolygon[]) {
  if (JSON.stringify(polys) === JSON.stringify(current)) return;
  current = polys;
  version++;
  for (const fn of listeners) fn();
}
export function onParkFootprint(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); }
