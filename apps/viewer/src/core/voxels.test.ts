import { describe, expect, it } from 'vitest';
import {
  BUILT_SHARE, CHUNK, HEIGHT_CLASSES, INSTANCE_FLOATS, VIEW_CEILING, VIEW_RADIUS, VOXEL_COLORS, VOXEL_KINDS, boundsOf, buildChunk, byChunk, cellKey, classCounts, coarsen, cubesFor,
  drawnVoxelHeight, groundFrom, heightClass, instanceBytes, localFrameOf, lodSize, mergeKind, rasterize, viewChunks, viewCounts, voxelSizeOf, type FootprintPiece, type VoxelWorld,
} from './voxels';
import { UNKNOWN_H } from './building-look';

const square = (id: string, x: number, y: number, w: number, h: number | null, src: string | null, d = w): FootprintPiece => ({ id, h, src, rings: [[[x, y], [x + w, y], [x + w, y + d], [x, y + d], [x, y]]] });
const world = (ground: VoxelWorld['ground'] = () => 300, floor = 300): VoxelWorld => ({ ground, floor, exaggeration: 1, bounds: { x0: -6400, y0: -6400, x1: 6400, y1: 6400 } });

describe('voxels: the height sources', () => {
  it('keeps the four sources of the one height method and calls everything else unknown', () => {
    expect(heightClass(12, 'm')).toBe('m');
    expect(heightClass(12, 'l')).toBe('l');
    expect(heightClass(12, 'ua')).toBe('ua');
    expect(heightClass(12, 'globfp')).toBe('globfp');
    expect(heightClass(null, 'm')).toBe('unknown');
    expect(heightClass(12, null)).toBe('unknown');
    expect(heightClass(12, 'qa-failed')).toBe('unknown');
    expect(heightClass(0, 'ua')).toBe('unknown');
  });
  it('draws an unknown height 9 m tall and never under one cube', () => {
    expect(drawnVoxelHeight(null, 'unknown')).toBe(UNKNOWN_H);
    expect(drawnVoxelHeight(40, 'unknown')).toBe(UNKNOWN_H);
    expect(drawnVoxelHeight(40, 'ua')).toBe(40);
    expect(cubesFor(9, 5)).toBe(2);
    expect(cubesFor(9, 20)).toBe(1);
    expect(cubesFor(47, 10)).toBe(5);
  });
  it('has a color for every material on both themes, unknown apart from the terrain', () => {
    for (const mode of ['light', 'dark'] as const) {
      const c = VOXEL_COLORS[mode];
      expect(new Set(VOXEL_KINDS.map((k) => c[k])).size).toBe(VOXEL_KINDS.length);
      for (const k of VOXEL_KINDS) expect(c[k]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('voxels: the size and the level of detail', () => {
  it('reads the cube from the view and falls back to 10 m', () => {
    expect(voxelSizeOf('5')).toBe(5);
    expect(voxelSizeOf('20')).toBe(20);
    expect(voxelSizeOf(undefined)).toBe(10);
    expect(voxelSizeOf('7')).toBe(10);
  });
  it('grows the cube as the map zooms out, never under the one chosen', () => {
    expect(lodSize(16, 5)).toBe(5);
    expect(lodSize(15, 5)).toBe(10);
    expect(lodSize(14, 5)).toBe(20);
    expect(lodSize(13, 5)).toBe(40);
    expect(lodSize(11, 5)).toBe(80);
    expect(lodSize(16, 20)).toBe(20);
    for (let z = 10; z <= 18; z += 0.25) expect(lodSize(z, 10)).toBeGreaterThanOrEqual(lodSize(z + 0.25, 10));
  });
  it('has the same ceiling of instances at every zoom', () => {
    const b = { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 };
    for (const size of [5, 10, 20, 40, 80]) expect(viewChunks(123, -456, size, b).length).toBe((2 * VIEW_RADIUS + 1) ** 2);
    expect(VIEW_CEILING).toBe(81 * 4096 * 2);
    expect(instanceBytes(1000)).toBe(16000);
  });
  it('draws only the chunks that touch the place', () => {
    const list = viewChunks(0, 0, 10, { x0: 0, y0: 0, x1: 700, y1: 100 });
    expect(list).toEqual([[0, 0], [1, 0]]);
  });
});

describe('voxels: the footprints on the grid', () => {
  it('builds the cells whose center is inside, and leaves a courtyard open', () => {
    const r = rasterize([{ id: 'a', h: 20, src: 'l', rings: [[[0, 0], [30, 0], [30, 30], [0, 30], [0, 0]], [[10, 10], [20, 10], [20, 20], [10, 20], [10, 10]]] }]);
    expect(r.cells.size).toBe(36 - 4);
    expect(r.cells.has(cellKey(2, 2))).toBe(false);
    expect(r.cells.has(cellKey(0, 0))).toBe(true);
    expect(r.cells.has(cellKey(6, 0))).toBe(false);
  });
  it('gives the pieces of one building one entry, and the same result whatever the order', () => {
    const pieces = [square('a', 0, 0, 20, 12, 'ua', 10), square('a', 0, 10, 20, 12, 'ua', 10), square('b', 10, 0, 20, null, null), square('c', 10, 0, 20, 30, 'm')];
    const one = rasterize(pieces), two = rasterize([...pieces].reverse());
    expect(one.buildings.length).toBe(3);
    const owner = (r: typeof one, ix: number, iy: number) => r.buildings[r.cells.get(cellKey(ix, iy))!].id;
    // Contested cells: a known height over an unknown, then the taller.
    expect(owner(one, 2, 0)).toBe('c');
    expect(owner(two, 2, 0)).toBe('c');
    expect(owner(one, 0, 0)).toBe('a');
    expect([...one.cells].map(([k, b]) => `${k}:${one.buildings[b].id}`).sort()).toEqual([...two.cells].map(([k, b]) => `${k}:${two.buildings[b].id}`).sort());
    expect(classCounts(one.buildings)).toEqual({ m: 1, l: 0, ua: 1, globfp: 0, unknown: 1 });
  });
  it('keeps a coarse cell when at least a quarter of it is built, by the building with the most of it', () => {
    // A 20 m cell has 16 cells of 5 m: 4 are a quarter.
    const r = rasterize([square('small', 0, 0, 10, 6, 'l'), square('tiny', 40, 0, 5, 6, 'l'), square('big', 60, 0, 20, 30, 'ua', 15), square('shed', 60, 15, 20, 4, 'm', 5)]);
    const c = coarsen(r, 20);
    expect(BUILT_SHARE).toBe(0.25);
    expect(c.cells.has(cellKey(0, 0))).toBe(true);
    expect(c.cells.has(cellKey(2, 0))).toBe(false);
    expect(c.buildings[c.cells.get(cellKey(3, 0))!].id).toBe('big');
    expect(coarsen(r, 5)).toBe(r);
  });
});

describe('voxels: the chunks', () => {
  const r = rasterize([square('a', 0, 0, 20, 21, 'ua'), square('u', 100, 100, 10, null, null), square('m', 200, 0, 10, 47, 'm')]);
  it('stands each building on its terrain column, in whole cubes', () => {
    const ground = (x: number) => 300 + x / 10;
    const c = buildChunk(10, 0, 0, world(ground), byChunk(coarsen(r, 10)).get('0,0'), r.buildings);
    expect(c.instances.terrain).toBe(CHUNK * CHUNK);
    expect(c.instances.ua).toBe(4);
    expect(c.instances.unknown).toBe(1);
    expect(c.instances.m).toBe(1);
    // The unknown building: on the ground at x = 105 (10.5 m over the floor: 2 cubes of terrain), one cube of 10 m for 9 m.
    expect([...c.data.unknown]).toEqual([100, 100, 20, 10]);
    // 47 m measured: 5 cubes; 21 m: 2 cubes.
    expect(c.data.m[3]).toBe(50);
    expect(c.data.ua[3]).toBe(20);
    expect(c.cubes.m).toBe(5);
    expect(c.flat).toBe(0);
  });
  it('counts a cell without terrain and draws it one cube tall, never a guessed height', () => {
    const c = buildChunk(10, 0, 0, world((x) => (x < 100 ? null : 320)), undefined, []);
    expect(c.flat).toBe(10 * CHUNK);
    expect(c.data.terrain[3]).toBe(10);
    expect(c.data.terrain[10 * INSTANCE_FLOATS + 3]).toBe(30);
  });
  it('leaves out the cells outside the place', () => {
    const w = { ...world(), bounds: { x0: 0, y0: 0, x1: 100, y1: 50 } };
    expect(buildChunk(10, 0, 0, w, undefined, []).instances.terrain).toBe(50);
    expect(buildChunk(10, -1, 0, w, undefined, []).instances.terrain).toBe(0);
  });
  it('is the same, byte for byte, when built again (the export draws a frame from its camera alone)', () => {
    const ground = (x: number, y: number) => 300 + Math.sin(x / 90) * 20 + y / 50;
    const view = (order: 1 | -1) => {
      const raster = coarsen(rasterize(order === 1 ? [square('a', 0, 0, 20, 21, 'ua'), square('u', 100, 100, 10, null, null)] : [square('u', 100, 100, 10, null, null), square('a', 0, 0, 20, 21, 'ua')]), 10), idx = byChunk(raster);
      return viewChunks(40, 40, 10, world().bounds, 1).map(([cx, cy]) => buildChunk(10, cx, cy, world(ground), idx.get(`${cx},${cy}`), raster.buildings));
    };
    const a = view(1), b = view(-1);
    for (const k of VOXEL_KINDS) {
      const ma = mergeKind(a, k), mb = mergeKind(b, k);
      expect(ma.count).toBe(mb.count);
      expect(Buffer.from(ma.array.buffer, 0, ma.count * 16).equals(Buffer.from(mb.array.buffer, 0, mb.count * 16))).toBe(true);
    }
    const n = viewCounts(a);
    expect(n.total).toBe(9 * CHUNK * CHUNK + 4 + 1);
    expect(HEIGHT_CLASSES.reduce((s, k) => s + n.instances[k], 0)).toBe(5);
  });
  it('reuses a buffer that is large enough', () => {
    const c = [buildChunk(10, 0, 0, world(), undefined, [])];
    const first = mergeKind(c, 'terrain');
    expect(mergeKind(c, 'terrain', first.array).array).toBe(first.array);
    expect(mergeKind(c, 'terrain', new Float32Array(8)).array.length).toBeGreaterThanOrEqual(CHUNK * CHUNK * INSTANCE_FLOATS);
  });
});

describe('voxels: the ground and the local frame', () => {
  it('goes to local meters and back', () => {
    const f = localFrameOf([23.5899, 46.7697]);
    const [x, y] = f.toLocal(23.6, 46.78);
    expect(x).toBeGreaterThan(700); expect(x).toBeLessThan(800);
    expect(y).toBeGreaterThan(1100); expect(y).toBeLessThan(1200);
    const [lng, lat] = f.toLngLat(x, y);
    expect(lng).toBeCloseTo(23.6, 9); expect(lat).toBeCloseTo(46.78, 9);
    const b = boundsOf([23.47, 46.71, 23.72, 46.82], f);
    expect(b.x0 % 80 === 0 && b.y1 % 80 === 0).toBe(true);
    expect(b.x0).toBeLessThan(0); expect(b.y1).toBeGreaterThan(0);
  });
  it('reads the ground between its samples and says null where a sample is missing', () => {
    const g = groundFrom({ x0: 0, y0: 0, step: 20, nx: 3, ny: 2, h: Float32Array.from([300, 320, NaN, 300, 320, 340]) });
    expect(g.floor).toBe(300);
    expect(g.ground(10, 10)).toBeCloseTo(310, 5);
    expect(g.ground(30, 10)).toBeNull();
    expect(g.ground(-1, 0)).toBeNull();
  });
});
