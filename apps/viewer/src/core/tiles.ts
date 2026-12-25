// Features from the finest tiles only. querySourceFeatures returns every loaded tile, and while the map moves a coarser
// parent tile stays loaded beside its finer children (and covers the distance under a pitched view): its simplified
// lines lie a few metres off the ones drawn, so anything built from both (traffic, the car's streets) is doubled and
// shifted. A feature is kept unless a finer loaded tile covers the same ground.
import { overridesVersion, patchedProperties } from './building-overrides';
import type { Geometry, Position } from 'geojson';
import type { Map as MLMap, MapGeoJSONFeature } from 'maplibre-gl';

// `_x`, `_y`, `_z` are in MapLibre's GeoJSONFeature type but underscored: without them (a renamed field), every feature
// is kept (doubles under a moving view, nothing lost) rather than any dropped.
export interface TileTagged { _x?: number; _y?: number; _z?: number }

export function finestTiles<T extends TileTagged>(features: T[]): T[] {
  const loaded = new Set<string>();
  let maxZ = -1;
  for (const f of features) {
    if (f._z === undefined) return features; // not from vector tiles (GeoJSON): nothing to choose
    loaded.add(`${f._z}/${f._x}/${f._y}`);
    maxZ = Math.max(maxZ, f._z);
  }
  // A coarse tile is not dropped whole when
  // any finer child is loaded (one cached z14 tile emptied the z12 tile round it); each feature is dropped only when a
  // finer loaded tile holds the ground under its own first point.
  const tileOf = (lng: number, lat: number, z: number): [number, number] => {
    const n = 2 ** z, la = (lat * Math.PI) / 180;
    return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2) * n)];
  };
  const firstPoint = (g: { type: string; coordinates?: unknown }): [number, number] | null => {
    let c = g.coordinates as unknown;
    while (Array.isArray(c) && Array.isArray(c[0])) c = c[0];
    return Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number' ? [c[0], c[1]] : null;
  };
  // Without a geometry (a bare tag) the tile's coverage decides, as before.
  const coveredFiner = (z: number, x: number, y: number) => {
    for (let dz = 1; z + dz <= maxZ; dz++) {
      const n = 1 << dz;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (loaded.has(`${z + dz}/${x * n + i}/${y * n + j}`)) return true;
    }
    return false;
  };
  const memo = new Map<string, boolean>();
  return features.filter((f) => {
    const z = f._z!;
    if (z >= maxZ) return true;
    const g = (f as unknown as { geometry?: { type: string; coordinates?: unknown } }).geometry;
    const p = g ? firstPoint(g) : null;
    if (!p) { const k = `${z}/${f._x}/${f._y}`; if (!memo.has(k)) memo.set(k, !coveredFiner(z, f._x!, f._y!)); return memo.get(k)!; }
    for (let fz = z + 1; fz <= maxZ; fz++) { const [tx, ty] = tileOf(p[0], p[1], fz); if (loaded.has(`${fz}/${tx}/${ty}`)) return false; }
    return true;
  });
}

/** The features of one source layer, from the finest loaded tiles only. */
export function finestFeatures(m: MLMap, source: string, sourceLayer: string): MapGeoJSONFeature[] {
  const out = finestTiles(m.querySourceFeatures(source, { sourceLayer }) as (MapGeoJSONFeature & TileTagged)[]);
  // The place's checked buildings (core/building-overrides.ts).
  if (sourceLayer === 'buildings' && overridesVersion() > 0) for (const f of out) { const p = patchedProperties(f.properties); if (p !== f.properties) f.properties = p; }
  return out;
}

/** A (multi)polygon as a list of polygons (rings); anything else as none. */
export function polygonsOf(g: Geometry): Position[][][] {
  return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
}

/** A (multi)line as a list of lines; anything else as none. */
export function linesOf(g: Geometry): Position[][] {
  return g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
}
