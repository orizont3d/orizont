// The voxel board (module `voxeli`): the terrain and the buildings as columns of cubes on one grid, in the layer's local
// metres (x east, y north, the place's center at 0, 0). Everything here is pure, so a frame is a function of the place's
// data, the cube size and the camera: the same view gives the same instances, in the same order (the video export).
//
//  - The footprints are rasterized ONCE on a 5 m grid (a cell is built when its center is inside a footprint). The
//    coarser sizes are read from that raster: a cell is built when at least a quarter of its 5 m cells are, and it takes
//    the building that holds the most of them. Small buildings drop out as the cubes grow (a generalization, counted).
//  - The height of a building is the app's one method (OSM height, OSM levels, Urban Atlas block height, 3D-GloBFP),
//    rounded to whole cubes, never less than one. Unknown is drawn 9 m (UNKNOWN_H) in its own hatched material.
//  - The terrain is one column per cell, from the plinth to the ground's height floored to whole cubes; a cell whose
//    terrain could not be read stands one cube tall and is counted (`flat`), never a guessed height.
//  - A column is ONE instance (x, y, base, height); the joints between its cubes are drawn by the material. One
//    instanced mesh per material: the terrain and the five height sources, six draw calls.
//  - Level of detail: the cube size grows as the map zooms out (never under the size chosen), and only the chunks
//    (64 x 64 cells) around the camera's target are drawn, so the instance count has the same ceiling at every zoom.
import { UNKNOWN_H } from './building-look';

export const VOXEL_SIZES = [5, 10, 20] as const;
export type VoxelSize = (typeof VOXEL_SIZES)[number];
export const DEFAULT_VOXEL_SIZE: VoxelSize = 10;
/** The raster's own cell (m): the finest cube. */
export const BASE_CELL = 5;
export const LOD_SIZES = [5, 10, 20, 40, 80] as const;
/** Cells on a chunk's side. */
export const CHUNK = 64;
/** Chunks drawn on each side of the one under the camera's target (4 = 9 x 9 chunks). */
export const VIEW_RADIUS = 4;
/** The share of a coarse cell's 5 m cells that must be built for the cell to be built. */
export const BUILT_SHARE = 0.25;
export const HEIGHT_CLASSES = ['m', 'l', 'ua', 'globfp', 'unknown'] as const;
export type HeightClass = (typeof HEIGHT_CLASSES)[number];
export const VOXEL_KINDS = ['terrain', ...HEIGHT_CLASSES] as const;
export type VoxelKind = (typeof VOXEL_KINDS)[number];
/** Floats per instance: x, y (the cell's south-west corner), the column's base, its height. */
export const INSTANCE_FLOATS = 4;

/** The materials' colors: the top face is drawn in exactly this color, the sides the same color under a neutral light.
 *  Four hues that stay apart for the common color vision deficiencies; unknown is gray AND hatched. */
export const VOXEL_COLORS: Record<'light' | 'dark', Record<VoxelKind, string>> = {
  light: { terrain: '#d8d3c7', m: '#0072b2', l: '#56b4e9', ua: '#e69f00', globfp: '#cc79a7', unknown: '#9aa0a8' },
  dark: { terrain: '#3b4150', m: '#3d9bd6', l: '#8fd0f5', ua: '#f0b53a', globfp: '#dd97bd', unknown: '#6c7385' },
};

export const voxelSizeOf = (variant: string | undefined): VoxelSize => {
  const n = Number(variant);
  return (VOXEL_SIZES as readonly number[]).includes(n) ? (n as VoxelSize) : DEFAULT_VOXEL_SIZE;
};

/** The cube drawn at a zoom: the zoom's own size, never under the one chosen. No hysteresis: a function of the zoom. */
export function lodSize(zoom: number, chosen: number): number {
  const byZoom = zoom >= 15.5 ? 5 : zoom >= 14.5 ? 10 : zoom >= 13.5 ? 20 : zoom >= 12.5 ? 40 : 80;
  return Math.max(chosen, byZoom);
}

export const heightClass = (h: unknown, src: unknown): HeightClass =>
  (typeof h === 'number' && Number.isFinite(h) && h > 0 && (src === 'm' || src === 'l' || src === 'ua' || src === 'globfp') ? src : 'unknown');

/** The height a class draws: the building's own, or UNKNOWN_H for unknown (never written back as a value). */
export const drawnVoxelHeight = (h: number | null, cls: HeightClass) => (cls === 'unknown' || h === null ? UNKNOWN_H : h);
/** Whole cubes for a height, at least one. */
export const cubesFor = (heightM: number, size: number) => Math.max(1, Math.round(heightM / size));

type Pt = [number, number];
/** One polygon of a building (outer ring, then holes) in local meters; a building cut by tile edges comes in pieces. */
export interface FootprintPiece { id: string; h: number | null; src: string | null; rings: Pt[][] }
export interface VoxelBuilding { id: string; h: number | null; cls: HeightClass }
export interface Raster { size: number; /** cell key -> index in `buildings` */ cells: Map<number, number>; buildings: VoxelBuilding[] }

const OFF = 32768;
export const cellKey = (ix: number, iy: number) => (iy + OFF) * 65536 + (ix + OFF);
export const cellOf = (key: number): [number, number] => [(key % 65536) - OFF, Math.floor(key / 65536) - OFF];

/** Which of two buildings keeps a contested cell, whatever the order they came in: a known height over an unknown,
 *  then the taller, then the smaller id. */
function wins(a: VoxelBuilding, b: VoxelBuilding): boolean {
  const ka = a.cls !== 'unknown', kb = b.cls !== 'unknown';
  if (ka !== kb) return ka;
  const ha = a.h ?? 0, hb = b.h ?? 0;
  if (ha !== hb) return ha > hb;
  return a.id < b.id;
}

/** The footprints on the 5 m grid: a cell belongs to the building whose footprint holds its center (even-odd, so
 *  courtyards stay open). Pieces of one building share its entry. */
export function rasterize(pieces: FootprintPiece[], cell = BASE_CELL): Raster {
  const buildings: VoxelBuilding[] = [], index = new Map<string, number>(), cells = new Map<number, number>();
  const xs: number[] = [];
  for (const p of pieces) {
    let b = index.get(p.id);
    if (b === undefined) { b = buildings.length; index.set(p.id, b); buildings.push({ id: p.id, h: typeof p.h === 'number' && Number.isFinite(p.h) ? p.h : null, cls: heightClass(p.h, p.src) }); }
    let y0 = Infinity, y1 = -Infinity;
    for (const r of p.rings) for (const q of r) { if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    if (!(y1 > y0)) continue;
    for (let iy = Math.ceil(y0 / cell - 0.5); (iy + 0.5) * cell < y1; iy += 1) {
      const yc = (iy + 0.5) * cell;
      xs.length = 0;
      for (const r of p.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if (yi > yc !== yj > yc) xs.push(xi + ((yc - yi) * (xj - xi)) / (yj - yi));
      }
      xs.sort((a, c) => a - c);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let ix = Math.ceil(xs[k] / cell - 0.5); (ix + 0.5) * cell < xs[k + 1]; ix += 1) {
          const key = cellKey(ix, iy), has = cells.get(key);
          if (has === undefined || (has !== b && wins(buildings[b], buildings[has]))) cells.set(key, b);
        }
      }
    }
  }
  return { size: cell, cells, buildings };
}

/** The raster at a coarser cube: built where at least BUILT_SHARE of the fine cells are, by the building with the most
 *  of them. The size must be a whole multiple of the raster's. */
export function coarsen(base: Raster, size: number, share = BUILT_SHARE): Raster {
  const f = Math.round(size / base.size);
  if (f <= 1) return base;
  const tally = new Map<number, number[]>();
  for (const [key, b] of base.cells) {
    const [ix, iy] = cellOf(key), ck = cellKey(Math.floor(ix / f), Math.floor(iy / f));
    const t = tally.get(ck);
    if (t) t.push(b); else tally.set(ck, [b]);
  }
  const need = share * f * f, cells = new Map<number, number>();
  for (const [ck, list] of tally) {
    if (list.length < need) continue;
    const count = new Map<number, number>();
    for (const b of list) count.set(b, (count.get(b) ?? 0) + 1);
    let best = -1, n = 0;
    for (const [b, c] of count) if (c > n || (c === n && wins(base.buildings[b], base.buildings[best]))) { best = b; n = c; }
    cells.set(ck, best);
  }
  return { size, cells, buildings: base.buildings };
}

export const chunkKey = (cx: number, cy: number) => `${cx},${cy}`;
/** The built cells of a raster by chunk, as (ix, iy, building) triples in a fixed order (by row, then by column). */
export function byChunk(r: Raster): Map<string, Int32Array> {
  const lists = new Map<string, number[]>();
  for (const key of [...r.cells.keys()].sort((a, b) => a - b)) {
    const [ix, iy] = cellOf(key), ck = chunkKey(Math.floor(ix / CHUNK), Math.floor(iy / CHUNK));
    let l = lists.get(ck);
    if (!l) lists.set(ck, l = []);
    l.push(ix, iy, r.cells.get(key)!);
  }
  return new Map([...lists].map(([k, l]) => [k, Int32Array.from(l)]));
}

export interface Bounds { x0: number; y0: number; x1: number; y1: number }
/** The chunks drawn round a target, clipped to the place's bounds, by row then by column. */
export function viewChunks(x: number, y: number, size: number, bounds: Bounds, radius = VIEW_RADIUS): [number, number][] {
  const side = size * CHUNK, cx0 = Math.floor(x / side), cy0 = Math.floor(y / side), out: [number, number][] = [];
  for (let cy = cy0 - radius; cy <= cy0 + radius; cy += 1) for (let cx = cx0 - radius; cx <= cx0 + radius; cx += 1) {
    if (cx * side < bounds.x1 && (cx + 1) * side > bounds.x0 && cy * side < bounds.y1 && (cy + 1) * side > bounds.y0) out.push([cx, cy]);
  }
  return out;
}

export interface VoxelWorld {
  /** The ground's height (m) at a local point, null where the terrain could not be read. */
  ground: (x: number, y: number) => number | null;
  /** The plinth's level (m): the lowest ground of the place. */
  floor: number;
  /** The relief's vertical exaggeration (1 = true to scale, as the buildings always are). */
  exaggeration: number;
  bounds: Bounds;
}
/** The ground sampled on a regular grid of the local frame (NaN = not read), row by row from the south-west. */
export interface GroundGrid { x0: number; y0: number; step: number; nx: number; ny: number; h: Float32Array }
/** The grid as a ground function (bilinear between its four nearest samples, null when one of them is missing or the
 *  point is outside) and its lowest value, the plinth. */
export function groundFrom(g: GroundGrid): { ground: (x: number, y: number) => number | null; floor: number } {
  let floor = Infinity;
  for (let i = 0; i < g.h.length; i += 1) if (g.h[i] < floor) floor = g.h[i];
  const ground = (x: number, y: number) => {
    const u = (x - g.x0) / g.step, v = (y - g.y0) / g.step;
    if (!(u >= 0 && v >= 0 && u <= g.nx - 1 && v <= g.ny - 1)) return null;
    const i = Math.min(g.nx - 2, Math.floor(u)), j = Math.min(g.ny - 2, Math.floor(v)), a = u - i, b = v - j, o = j * g.nx + i;
    const r = (g.h[o] * (1 - a) + g.h[o + 1] * a) * (1 - b) + (g.h[o + g.nx] * (1 - a) + g.h[o + g.nx + 1] * a) * b;
    return Number.isNaN(r) ? null : r;
  };
  return { ground, floor: Number.isFinite(floor) ? floor : 0 };
}
/** Samples a lng / lat height lookup on the grid that covers the bounds. */
export function sampleGround(bounds: Bounds, step: number, frame: LocalFrame, heightAt: (lng: number, lat: number) => number | null): GroundGrid {
  const nx = Math.ceil((bounds.x1 - bounds.x0) / step) + 1, ny = Math.ceil((bounds.y1 - bounds.y0) / step) + 1, h = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j += 1) for (let i = 0; i < nx; i += 1) {
    const [lng, lat] = frame.toLngLat(bounds.x0 + i * step, bounds.y0 + j * step), v = heightAt(lng, lat);
    h[j * nx + i] = v === null || !Number.isFinite(v) ? NaN : v;
  }
  return { x0: bounds.x0, y0: bounds.y0, step, nx, ny, h };
}

/** The layer's local frame round a center, the same as three/layer-camera.ts localFrame (Web Mercator, scaled to
 *  meters at the center's latitude), without the map: x east, y north. */
export interface LocalFrame { toLocal: (lng: number, lat: number) => [number, number]; toLngLat: (x: number, y: number) => [number, number] }
export function localFrameOf(center: [number, number]): LocalFrame {
  const mx = (lng: number) => (180 + lng) / 360, my = (lat: number) => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
  const ox = mx(center[0]), oy = my(center[1]), s = 1 / (2 * Math.PI * 6371008.8 * Math.cos((center[1] * Math.PI) / 180));
  return {
    toLocal: (lng, lat) => [(mx(lng) - ox) / s, -(my(lat) - oy) / s],
    toLngLat: (x, y) => [(ox + x * s) * 360 - 180, (360 / Math.PI) * Math.atan(Math.exp(((180 - (oy - y * s) * 360) * Math.PI) / 180)) - 90],
  };
}
/** The place's bbox (west, south, east, north) in the local frame, snapped outward to whole cubes of the coarsest size
 *  so every size covers the same ground. */
export function boundsOf(bbox: number[], frame: LocalFrame): Bounds {
  const [x0, y0] = frame.toLocal(bbox[0], bbox[1]), [x1, y1] = frame.toLocal(bbox[2], bbox[3]), q = LOD_SIZES[LOD_SIZES.length - 1];
  return { x0: Math.floor(x0 / q) * q, y0: Math.floor(y0 / q) * q, x1: Math.ceil(x1 / q) * q, y1: Math.ceil(y1 / q) * q };
}

export type KindCounts = Record<VoxelKind, number>;
export const zeroCounts = (): KindCounts => ({ terrain: 0, m: 0, l: 0, ua: 0, globfp: 0, unknown: 0 });
export interface VoxelChunk {
  key: string; size: number;
  /** Per material: x, y, base, height per column. */
  data: Record<VoxelKind, Float32Array>;
  /** Columns (instances) and the cubes they stand for, per material. */
  instances: KindCounts; cubes: KindCounts;
  /** Cells whose terrain could not be read. */
  flat: number;
}

/** One chunk: its terrain columns, then its building columns standing on them. */
export function buildChunk(size: number, cx: number, cy: number, world: VoxelWorld, built: Int32Array | undefined, buildings: VoxelBuilding[]): VoxelChunk {
  const { bounds: b } = world, level = new Int16Array(CHUNK * CHUNK).fill(-1), terrain: number[] = [];
  const instances = zeroCounts(), cubes = zeroCounts();
  let flat = 0;
  for (let j = 0; j < CHUNK; j += 1) for (let i = 0; i < CHUNK; i += 1) {
    const ix = cx * CHUNK + i, iy = cy * CHUNK + j, x = (ix + 0.5) * size, y = (iy + 0.5) * size;
    if (x < b.x0 || x >= b.x1 || y < b.y0 || y >= b.y1) continue;
    const g = world.ground(x, y);
    if (g === null) flat += 1;
    const lv = g === null ? 0 : Math.max(0, Math.min(32000, Math.floor(((g - world.floor) * world.exaggeration) / size)));
    level[j * CHUNK + i] = lv;
    terrain.push(ix * size, iy * size, 0, (lv + 1) * size);
    cubes.terrain += lv + 1;
  }
  instances.terrain = terrain.length / INSTANCE_FLOATS;
  const lists: Record<HeightClass, number[]> = { m: [], l: [], ua: [], globfp: [], unknown: [] };
  for (let k = 0; built && k < built.length; k += 3) {
    const ix = built[k], iy = built[k + 1], bd = buildings[built[k + 2]];
    const lv = level[(iy - cy * CHUNK) * CHUNK + (ix - cx * CHUNK)];
    if (lv < 0 || !bd) continue;
    const n = cubesFor(drawnVoxelHeight(bd.h, bd.cls), size);
    lists[bd.cls].push(ix * size, iy * size, (lv + 1) * size, n * size);
    instances[bd.cls] += 1; cubes[bd.cls] += n;
  }
  return {
    key: `${size}:${chunkKey(cx, cy)}`, size, flat, instances, cubes,
    data: { terrain: Float32Array.from(terrain), m: Float32Array.from(lists.m), l: Float32Array.from(lists.l), ua: Float32Array.from(lists.ua), globfp: Float32Array.from(lists.globfp), unknown: Float32Array.from(lists.unknown) },
  };
}

/** The view's counts: the sum over its chunks. */
export function viewCounts(chunks: VoxelChunk[]): { instances: KindCounts; cubes: KindCounts; total: number; flat: number } {
  const instances = zeroCounts(), cubes = zeroCounts();
  let flat = 0, total = 0;
  for (const c of chunks) { flat += c.flat; for (const k of VOXEL_KINDS) { instances[k] += c.instances[k]; cubes[k] += c.cubes[k]; total += c.instances[k]; } }
  return { instances, cubes, total, flat };
}

/** One material's instances over the view's chunks, in the chunks' order; `into` is reused when it is large enough. */
export function mergeKind(chunks: VoxelChunk[], kind: VoxelKind, into?: Float32Array): { array: Float32Array; count: number } {
  let n = 0;
  for (const c of chunks) n += c.data[kind].length;
  // A new array has a quarter more room, so a view that grows a little does not make a new buffer every time.
  const array = into && into.length >= n ? into : new Float32Array(Math.max(Math.ceil(n * 1.25), 1024));
  let o = 0;
  for (const c of chunks) { array.set(c.data[kind], o); o += c.data[kind].length; }
  return { array, count: n / INSTANCE_FLOATS };
}

/** The estimate of the instance buffers' size: 4 floats per column, once on the GPU and once in the page's memory. */
export const instanceBytes = (instances: number) => instances * INSTANCE_FLOATS * 4;
/** The ceiling of a view: every cell of every chunk a terrain column with a building column on it. */
export const VIEW_CEILING = (2 * VIEW_RADIUS + 1) ** 2 * CHUNK * CHUNK * 2;

/** What a view is held to (map/voxels-cluj.test.ts measures it on Cluj-Napoca): 500,000 columns, which is 5 million
 *  triangles (10 per column) and 8 MB of instance buffers. The heaviest view measured there is about 440,000. */
export const VIEW_BUDGET = 500_000;
/** Triangles per column: a box without its bottom. */
export const COLUMN_TRIANGLES = 10;

/** The buildings of the place by height source (each building once). */
export function classCounts(buildings: VoxelBuilding[]): Record<HeightClass, number> {
  const out: Record<HeightClass, number> = { m: 0, l: 0, ua: 0, globfp: 0, unknown: 0 };
  for (const b of buildings) out[b.cls] += 1;
  return out;
}

/** What the module's panel shows of the board on the map (map/voxels.ts sets it; null when the board is off). */
export interface VoxelTable { size: number; chosen: number; buildings: Record<HeightClass, number>; instances: KindCounts; cubes: KindCounts; total: number; flat: number; bytes: number }
let table: VoxelTable | null = null;
const listeners = new Set<() => void>();
export const voxelTable = () => table;
export function setVoxelTable(t: VoxelTable | null) { table = t; for (const l of listeners) l(); }
export function onVoxelTable(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }
