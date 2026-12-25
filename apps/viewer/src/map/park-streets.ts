// While a step shows the hero car park as
// a park (fx.parkGrow.dropStreets, the hero green), the basemap's transportation lines wholly inside its footprint
// (the parking aisles, the service ways) are filtered out with MapLibre's `within`, and their own filters come back
// when it goes. The street surface and the cars read the same footprint (core/inside-park.ts). The park's gravel
// alleys (fx:park-alleys) are a GeoJSON layer of their own and stay.
import type { FilterSpecification, Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { polygonsOf, setParkFootprint, type ParkPolygon } from '../core/inside-park';
import { vectorSource } from './streets';

type Spec = typeof import('@maplibre/maplibre-gl-style-spec');
// The style spec's filter converter, loaded only when a step drops a park's streets (not in the main bundle).
let spec: Spec | undefined;
const loadSpec = () => import('@maplibre/maplibre-gl-style-spec').then((s) => (spec = s));

/** A layer's filter with the lines inside the polygons left out (a legacy filter converted first, with `s` the style
 *  spec module). */
export function withoutPark(filter: unknown, polys: ParkPolygon[], s: Pick<Spec, 'convertFilter' | 'expression'> | undefined = spec): FilterSpecification {
  // `within` keeps a line that leaves the polygon even by a metre,
  // and the aisles run out through the entrances; the test polygon is grown ~25 m round its centre, so an aisle with
  // its short exit is dropped while a public road along the edge (longer, mostly outside) stays.
  const geom = { type: 'MultiPolygon', coordinates: polys.map((poly) => poly.map((ring) => grow(ring as [number, number][], 25))) };
  const out = ['!', ['within', geom]];
  if (filter == null) return out as unknown as FilterSpecification;
  const expr = !s || s.expression.isExpressionFilter(filter) ? filter : s.convertFilter(filter as never);
  return ['all', expr, out] as unknown as FilterSpecification;
}

/** The basemap's (and the app's own) line layers on the transportation source-layer. */
export function transportationLines(m: MLMap): string[] {
  const src = vectorSource(m);
  if (!src) return [];
  return m.getLayersOrder().filter((id) => {
    const l = m.getLayer(id) as unknown as { type?: string; source?: string; sourceLayer?: string } | undefined;
    return l?.type === 'line' && l.source === src && l.sourceLayer === 'transportation';
  });
}

/** The basemap's area layers (fill, fill-extrusion) on
 *  its vector source except the water and the buildings: the car park's stalls (parking_space, OSM's small polygons)
 *  and the like, each hidden with the same `within` filter when it lies wholly inside the park. */
export function parkAreaLayers(m: MLMap): string[] {
  const src = vectorSource(m);
  if (!src) return [];
  return m.getLayersOrder().filter((id) => {
    const l = m.getLayer(id) as unknown as { type?: string; source?: string; sourceLayer?: string } | undefined;
    return (l?.type === 'fill' || l?.type === 'fill-extrusion') && l.source === src && !!l.sourceLayer && !/water|building/i.test(l.sourceLayer);
  });
}

const kept = new WeakMap<MLMap, Map<string, unknown>>();
const heroCache = new Map<string, Promise<ParkPolygon[]>>();
const want = new WeakMap<MLMap, string>();

function apply(m: MLMap, polys: ParkPolygon[]) {
  const store = kept.get(m) ?? new Map<string, unknown>();
  for (const id of [...transportationLines(m), ...parkAreaLayers(m)]) {
    if (store.has(id)) continue;
    const orig = m.getFilter(id);
    store.set(id, orig);
    m.setFilter(id, withoutPark(orig, polys));
  }
  kept.set(m, store);
}

function restore(m: MLMap) {
  const store = kept.get(m);
  if (!store) return;
  for (const [id, f] of store) if (m.getLayer(id)) m.setFilter(id, (f ?? null) as FilterSpecification | null);
  kept.delete(m);
}

/** The park's footprint on (its GeoJSON path) or off (null): the basemap's lines and the shared footprint follow.
 *  Cheap when nothing changed (called on every park-grow update). */
export function setParkStreets(m: MLMap, src: string | null) {
  const key = src ?? '';
  if (want.get(m) === key) { if (src && kept.has(m)) heroCache.get(src)?.then((p) => { if (want.get(m) === key && p.length) apply(m, p); }); return; }
  want.set(m, key);
  restore(m);
  if (!src) { setParkFootprint([]); return; }
  let p = heroCache.get(src);
  if (!p) { p = Promise.all([fetch(dataUrl(src)).then((r) => r.json()).then(polygonsOf), loadSpec()]).then(([polys]) => polys).catch(() => []); heroCache.set(src, p); }
  p.then((polys) => {
    if (want.get(m) !== key || !m.getStyle()) return;
    setParkFootprint(polys);
    if (polys.length) apply(m, polys);
  });
}

/** A ring grown by about `m` metres round its centroid. Pure. */
export function grow(ring: [number, number][], m: number): [number, number][] {
  const n = ring.length, cx = ring.reduce((a, p) => a + p[0], 0) / n, cy = ring.reduce((a, p) => a + p[1], 0) / n;
  const kx = 111320 * Math.cos((cy * Math.PI) / 180);
  return ring.map(([x, y]) => {
    const dx = (x - cx) * kx, dy = (y - cy) * 110540, d = Math.hypot(dx, dy) || 1, f = (d + m) / d;
    return [cx + (x - cx) * f, cy + (y - cy) * f] as [number, number];
  });
}
