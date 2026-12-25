// The voxel board on a map (core/voxels.ts, three/voxel-layer.ts): on while the module `voxeli` is on (`?m=voxeli`),
// taken away otherwise. Wired with one line in map/three-layers/wire-later.ts.
//
// What it reads, once per place:
//  - the footprints and their heights: the place's `buildings` archive, layer `buildings`, every tile at zoom 14
//    (id, h, h_src: the app's one height method, written by the pipeline). They are rasterized once on a 5 m grid;
//  - the terrain: the place's `terrain` source (Terrarium tiles) at zoom 13, sampled every 20 m over the place's bbox.
// The cube size is the module's view (`?v=voxeli:5`, `:10`, `:20`); the size drawn grows as the map zooms out. The
// chunks of a view are built in the frame that draws them and kept (the last 400), so Play and the export draw the same
// frame for the same camera. Nothing moves on its own: the layer has no clock.
import type { Map as MLMap } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { dataUrl } from '@orizont3d/data/data';
import type { OdModule } from '../core/module';
import type { Place, Theme } from '../core/types';
import {
  VOXEL_COLORS, boundsOf, buildChunk, byChunk, chunkKey, classCounts, coarsen, groundFrom, instanceBytes, localFrameOf, lodSize, rasterize, sampleGround, setVoxelTable,
  viewChunks, voxelSizeOf, type HeightClass, type Raster, type VoxelChunk, type VoxelWorld,
} from '../core/voxels';
import type { ChunksAt, VoxelLayer } from '../three/voxel-layer';
import { latest } from './three-layers/road-effects';
import { terrainHeights } from './terrain-heights';
import { readFootprints } from './voxel-footprints';

export const VOXEL_LAYER = 'three:voxels';
export const VOXEL_MODULE = 'voxeli';
const TERRAIN_ZOOM = 13, GROUND_STEP = 20, KEEP = 400;
type Pt = [number, number];

interface Loaded { center: Pt; world: VoxelWorld; base: Raster; classes: Record<HeightClass, number>; sizes: Map<number, { raster: Raster; chunks: Map<string, Int32Array> }>; cache: Map<string, VoxelChunk> }
const loads = new Map<string, Promise<Loaded | null>>();
const layers = new WeakMap<MLMap, { layer: VoxelLayer; key: string; place: string }>();
const tokens = new WeakMap<MLMap, object>();

function load(place: Place): Promise<Loaded | null> {
  let p = loads.get(place.id);
  if (!p) {
    p = (async (): Promise<Loaded | null> => {
      const url = place.sources?.buildings?.url;
      if (!url || !place.bbox) return null;
      const center = place.center as Pt, frame = localFrameOf(center), bounds = boundsOf(place.bbox, frame);
      const base = rasterize(await readFootprints(new PMTiles(dataUrl(url)), frame.toLocal));
      const terrain = place.sources?.terrain;
      let heightAt: ((lng: number, lat: number) => number | null) | null = null;
      if (terrain?.url) {
        const km = Math.max(bounds.x1, -bounds.x0, bounds.y1, -bounds.y0) / 1000 + 1;
        try { heightAt = await terrainHeights(terrain.url, terrain.tileSize ?? 256, center[0], center[1], km, terrain.maxzoom, TERRAIN_ZOOM); } catch { heightAt = null; }
      }
      // Without terrain every cell stands one cube tall (counted as flat): the buildings are still true.
      const g = groundFrom(sampleGround(bounds, GROUND_STEP, frame, heightAt ?? (() => null)));
      return { center, world: { ground: g.ground, floor: g.floor, exaggeration: 1, bounds }, base, classes: classCounts(base.buildings), sizes: new Map(), cache: new Map() };
    })().catch(() => null);
    loads.set(place.id, p);
    void p.then((v) => { if (!v) loads.delete(place.id); });
  }
  return p;
}

/** The chunks of a camera for a chosen cube, built where missing; the key names the view (size and chunk span). */
export function chunksFor(data: Loaded, chosen: number): ChunksAt {
  return (x, y, zoom) => {
    const size = lodSize(zoom, chosen), list = viewChunks(x, y, size, data.world.bounds);
    let s = data.sizes.get(size);
    if (!s) { const raster = coarsen(data.base, size); data.sizes.set(size, s = { raster, chunks: byChunk(raster) }); }
    const chunks = list.map(([cx, cy]) => {
      const key = `${size}:${chunkKey(cx, cy)}`;
      let c = data.cache.get(key);
      if (c) data.cache.delete(key); else c = buildChunk(size, cx, cy, data.world, s!.chunks.get(chunkKey(cx, cy)), data.base.buildings);
      data.cache.set(key, c);
      return c;
    });
    // The oldest chunks go once more than KEEP are held (a Map keeps the order of insertion).
    for (const k of data.cache.keys()) { if (data.cache.size <= KEEP) break; data.cache.delete(k); }
    const a = list[0], b = list[list.length - 1];
    return { key: a ? `${size}|${a[0]},${a[1]}|${b[0]},${b[1]}` : `${size}|none`, size, chunks };
  };
}

function drop(m: MLMap) {
  if (m.getLayer(VOXEL_LAYER)) m.removeLayer(VOXEL_LAYER);
  layers.delete(m);
  setVoxelTable(null);
}

export async function setVoxels(m: MLMap, place: Place, theme: Theme, modules: OdModule[], before?: string) {
  const token = {};
  tokens.set(m, token);
  if (!modules.some((mod) => mod.id === VOXEL_MODULE)) { drop(m); return; }
  const data = await load(place);
  if (tokens.get(m) !== token || !m.getStyle()) return;
  if (!data) { console.info(`voxels: ${place.id}, the buildings could not be read (source buildings): nothing drawn`); drop(m); return; }
  const chosen = voxelSizeOf(latest(m).variant?.[VOXEL_MODULE]), look = { colors: VOXEL_COLORS[theme.mode] }, key = `${chosen}|${theme.mode}`;
  let has = layers.get(m);
  try {
    if (has && has.place === place.id) {
      if (has.key !== key) { has.layer.set(chunksFor(data, chosen), look); has.key = key; }
      if (!m.getLayer(VOXEL_LAYER)) m.addLayer(has.layer, before && m.getLayer(before) ? before : undefined);
    } else {
      if (has) drop(m);
      const { VoxelLayer } = await import('../three/voxel-layer');
      if (tokens.get(m) !== token || !m.getStyle()) return;
      const layer = new VoxelLayer(VOXEL_LAYER, data.center, chunksFor(data, chosen), look);
      m.addLayer(layer, before && m.getLayer(before) ? before : undefined);
      has = { layer, key, place: place.id };
      layers.set(m, has);
      // One line in the console, so a board that does not show can be told apart from one that is not there.
      console.info(`voxels: ${place.id}, ${data.base.buildings.length} buildings on ${data.base.cells.size} cells of 5 m (${Object.entries(data.classes).map(([k, n]) => `${k} ${n}`).join(', ')}), cube chosen ${chosen} m`);
    }
  } catch { drop(m); return; }
  has.layer.onView = (size, c) => setVoxelTable({ size, chosen: voxelSizeOf(latest(m).variant?.[VOXEL_MODULE]), buildings: data.classes, instances: c.instances, cubes: c.cubes, total: c.total, flat: c.flat, bytes: instanceBytes(c.total) });
  m.triggerRepaint();
}

/** For the checks: the board's numbers on this map (cube, instances, cubes, draw calls), null when it is not on. */
export const voxelStats = (m: MLMap) => layers.get(m)?.layer.stats() ?? null;
