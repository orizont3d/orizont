// A FEW realistic trees (the ez-tree models of the realistic themes) at the positions of the trees mapped in
// OpenStreetMap nearest the frame's centre (the position is the data, the model the look), only on the step that
// asks. The positions are read straight from the place's trees archive (OSM, pmtiles), so the copaci layer is never
// added to the map. Reflected in the water when the step names 'three:osm-trees' in fx.waterMirror.layers.
import type { Map as MLMap } from 'maplibre-gl';
import { hash01, PARK_TREES, type PlacedTree } from '../core/ez-trees';
import { treeLodLook } from '../three/trees/tree-lod';
import { treeLodAt } from '../core/gpu-tier';
import { tierQualityLevel } from './quality';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import { dataUrl } from '@orizont3d/data/data';

export const OSM_TREES = 'three:osm-trees';
export interface OsmTreesLook { enabled: boolean; max: number; radius: number; /** the scene's centre [lng, lat]; left out = the map's centre */ at?: [number, number] }

/** The `max` points nearest `c` within `radius` metres, each as a placed tree (variant and height from its own hash). Pure. */
export function placeNearest(points: [number, number][], c: [number, number], max: number, radius: number, variants: number, height: [number, number]): PlacedTree[] {
  const k = Math.cos((c[1] * Math.PI) / 180) * 111320;
  const seen = new Set<string>();
  return points
    .map(([lng, lat]) => ({ lng, lat, d: Math.hypot((lng - c[0]) * k, (lat - c[1]) * 110540) }))
    .filter((p) => p.d <= radius && !seen.has(`${p.lng.toFixed(6)},${p.lat.toFixed(6)}`) && seen.add(`${p.lng.toFixed(6)},${p.lat.toFixed(6)}`))
    .sort((a, b) => a.d - b.d).slice(0, max)
    .map((p, i) => { const r = hash01(Math.round(p.lng * 1e6), Math.round(p.lat * 1e6), 7); return { lng: p.lng, lat: p.lat, variant: i % Math.max(1, variants), h: height[0] + (height[1] - height[0]) * r, rot: r * Math.PI * 2 }; });
}

/** The positions the realistic OSM trees stand at for a look (the same `placeNearest` set, without the models),
 *  for the leaves that fall from them (fx.leaves.from 'osmTrees'). Pure. */
export function osmTreePositions(points: [number, number][], c: [number, number], look: Pick<OsmTreesLook, 'max' | 'radius'>): [number, number][] {
  return placeNearest(points, c, look.max, look.radius, 1, [0, 0]).map((t) => [t.lng, t.lat]);
}

const layerOf = new WeakMap<MLMap, import('../three/ez-trees-layer').EzTreesLayer>();
const READ_Z = 16;
const pointsCache = new Map<string, Promise<[number, number][]>>();

/** The mapped tree points within `radius` m of `c`, read from the archive's tiles at z16 (no map layer). */
export function readTreePoints(url: string, c: [number, number], radius: number): Promise<[number, number][]> {
  const key = `${url}|${c[0].toFixed(5)},${c[1].toFixed(5)}|${radius}`;
  let p = pointsCache.get(key);
  if (!p) {
    p = (async () => {
      const pm = new PMTiles(dataUrl(url)), n = 2 ** READ_Z;
      const dLng = radius / (Math.cos((c[1] * Math.PI) / 180) * 111320), dLat = radius / 110540;
      const tx = (lng: number) => Math.floor(((lng + 180) / 360) * n);
      const ty = (lat: number) => { const r = (lat * Math.PI) / 180; return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n); };
      const out: [number, number][] = [];
      for (let x = tx(c[0] - dLng); x <= tx(c[0] + dLng); x++) for (let y = ty(c[1] + dLat); y <= ty(c[1] - dLat); y++) {
        const t = await pm.getZxy(READ_Z, x, y);
        const l = t && new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.trees;
        if (!l) continue;
        for (let i = 0; i < l.length; i++) { const g = l.feature(i).toGeoJSON(x, y, READ_Z).geometry; if (g.type === 'Point') out.push(g.coordinates as [number, number]); else if (g.type === 'MultiPoint') for (const q of g.coordinates) out.push(q as [number, number]); }
      }
      return out;
    })().catch(() => []);
    pointsCache.set(key, p);
  }
  return p;
}

export async function setOsmTrees(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = (fxOf(theme) as unknown as { osmTrees: OsmTreesLook }).osmTrees;
  const has = layerOf.get(m);
  const url = place.sources?.trees?.url;
  if (!look?.enabled || !url) { if (has && m.getLayer(OSM_TREES)) m.removeLayer(OSM_TREES); layerOf.delete(m); return; }
  const c: [number, number] = look.at ?? [m.getCenter().lng, m.getCenter().lat];
  const pts = await readTreePoints(url, c, look.radius);
  if (!pts.length || !m.getStyle()) return;
  const tlook = { ...PARK_TREES, enabled: true, max: look.max, detail: 'full' as const, light: 'scene' as const };
  const trees = placeNearest(pts, c, look.max, look.radius, tlook.variants.length, tlook.height);
  const { EzTreesLayer } = await import('../three/ez-trees-layer');
  if (!m.getStyle() || !(fxOf(theme) as unknown as { osmTrees: OsmTreesLook }).osmTrees?.enabled) return;
  // The tier's tree detail only with `?f=gpu-tier` (level 0 without it: the default look, as before)
  const lod = treeLodAt(tierQualityLevel(m), treeLodLook(undefined));
  if (has) { has.set(trees, tlook, lod); if (!m.getLayer(OSM_TREES)) m.addLayer(has, before); return; }
  const layer = new EzTreesLayer(OSM_TREES, trees, tlook, lod);
  m.addLayer(layer, before);
  layerOf.set(m, layer);
}
