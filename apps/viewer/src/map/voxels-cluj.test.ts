// The voxel board's budget, measured on Cluj-Napoca's own data: the buildings archive (zoom 14) and the Terrarium tiles
// cached by the pipeline (zoom 13). Skipped where the data is not on disk. VOXEL_BUILDINGS names another archive (the
// one with the 3D-GloBFP step). The numbers are printed; VIEW_BUDGET (core/voxels.ts) is what a view is held to.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { PMTiles, type Source } from 'pmtiles';
import {
  CHUNK, HEIGHT_CLASSES, LOD_SIZES, VIEW_BUDGET, VIEW_RADIUS, VOXEL_KINDS, VOXEL_SIZES, boundsOf, buildChunk, byChunk, chunkKey, classCounts, coarsen, groundFrom, instanceBytes, localFrameOf, lodSize,
  mergeKind, rasterize, sampleGround, viewChunks, viewCounts, type FootprintPiece, type Raster, type VoxelWorld,
} from '../core/voxels';
import { lngLatToTile, terrarium } from '../core/viewshed';
import { readFootprints } from './voxel-footprints';

const ARCHIVE = process.env.VOXEL_BUILDINGS || '../../data/cluj-napoca/buildings.pmtiles';
const TILES = '../../data/_cache/terrain-tiles/s3.amazonaws.com';
const CENTER: [number, number] = [23.5899, 46.7697], BBOX = [23.47, 46.71, 23.72, 46.82], Z = 13;
const here = existsSync(ARCHIVE) && existsSync(TILES) && readdirSync(TILES).some((f) => f.startsWith(`${Z}-`));

class FileSource implements Source {
  private path: string;
  constructor(path: string) { this.path = path; }
  getKey() { return this.path; }
  async getBytes(offset: number, length: number) {
    const f = await open(this.path), b = Buffer.alloc(length), r = await f.read(b, 0, length, offset);
    await f.close();
    return { data: b.buffer.slice(b.byteOffset, b.byteOffset + r.bytesRead) as ArrayBuffer };
  }
}

/** An 8-bit RGB or RGBA PNG, not interlaced (the Terrarium tiles), as its rows of bytes. */
function png(path: string): { w: number; bpp: number; px: Uint8Array } {
  const b = readFileSync(path), idat: Buffer[] = [];
  let w = 0, h = 0, bpp = 3;
  for (let o = 8; o < b.length;) {
    const len = b.readUInt32BE(o), type = b.toString('latin1', o + 4, o + 8);
    if (type === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); bpp = b[o + 17] === 6 ? 4 : 3; if (b[o + 16] !== 8 || (b[o + 17] !== 2 && b[o + 17] !== 6) || b[o + 20] !== 0) throw new Error(`png: ${path} is not 8-bit RGB`); }
    if (type === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, px = new Uint8Array(stride * h);
  for (let y = 0; y < h; y += 1) {
    const f = raw[y * (stride + 1)], row = y * stride, src = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bpp ? px[row + i - bpp] : 0, up = y ? px[row - stride + i] : 0, c = y && i >= bpp ? px[row - stride + i - bpp] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      px[row + i] = (raw[src + i] + (f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0)) & 255;
    }
  }
  return { w, bpp, px };
}

function heightLookup(): (lng: number, lat: number) => number | null {
  const tiles = new Map<string, ReturnType<typeof png> | null>();
  return (lng, lat) => {
    const t = lngLatToTile(lng, lat, Z), tx = Math.floor(t.x), ty = Math.floor(t.y), key = `${Z}-${tx}-${ty}`;
    if (!tiles.has(key)) tiles.set(key, existsSync(`${TILES}/${key}.png`) ? png(`${TILES}/${key}.png`) : null);
    const tile = tiles.get(key);
    if (!tile) return null;
    const o = (Math.min(tile.w - 1, Math.floor((t.y - ty) * tile.w)) * tile.w + Math.min(tile.w - 1, Math.floor((t.x - tx) * tile.w))) * tile.bpp;
    return terrarium(tile.px[o], tile.px[o + 1], tile.px[o + 2]);
  };
}

describe.skipIf(!here)('voxels: the budget on Cluj-Napoca', () => {
  const frame = localFrameOf(CENTER), bounds = boundsOf(BBOX, frame);
  let pieces: FootprintPiece[] = [], base: Raster, world: VoxelWorld;
  const rasters = new Map<number, { raster: Raster; idx: Map<string, Int32Array> }>();
  const at = (size: number) => { let r = rasters.get(size); if (!r) { const raster = coarsen(base, size); rasters.set(size, r = { raster, idx: byChunk(raster) }); } return r; };
  const view = (lng: number, lat: number, zoom: number, chosen: number) => {
    const [x, y] = frame.toLocal(lng, lat), size = lodSize(zoom, chosen), r = at(size);
    return { size, chunks: viewChunks(x, y, size, bounds).map(([cx, cy]) => buildChunk(size, cx, cy, world, r.idx.get(chunkKey(cx, cy)), base.buildings)) };
  };

  it('reads every building of the archive and the terrain under the whole city', async () => {
    const t0 = performance.now();
    pieces = await readFootprints(new PMTiles(new FileSource(ARCHIVE)), frame.toLocal);
    const t1 = performance.now();
    base = rasterize(pieces);
    const t2 = performance.now();
    const g = groundFrom(sampleGround(bounds, 20, frame, heightLookup()));
    world = { ground: g.ground, floor: g.floor, exaggeration: 1, bounds };
    const t3 = performance.now(), classes = classCounts(base.buildings), n = base.buildings.length;
    console.info(`voxels Cluj: archive ${ARCHIVE}`);
    console.info(`voxels Cluj: ${pieces.length} pieces, ${n} buildings, ${base.cells.size} built cells of 5 m (${(base.cells.size * 25 / 1e4).toFixed(0)} ha); read ${(t1 - t0).toFixed(0)} ms, rasterize ${(t2 - t1).toFixed(0)} ms, terrain ${(t3 - t2).toFixed(0)} ms`);
    console.info(`voxels Cluj: height sources ${HEIGHT_CLASSES.map((k) => `${k} ${classes[k]} (${(100 * classes[k] / n).toFixed(1)} %)`).join(', ')}`);
    console.info(`voxels Cluj: plinth ${g.floor.toFixed(0)} m, bounds ${((bounds.x1 - bounds.x0) / 1000).toFixed(1)} x ${((bounds.y1 - bounds.y0) / 1000).toFixed(1)} km`);
    expect(n).toBeGreaterThan(30000);
    expect(HEIGHT_CLASSES.reduce((a, k) => a + classes[k], 0)).toBe(n);
    expect(g.floor).toBeGreaterThan(250); expect(g.floor).toBeLessThan(400);
    // The manifest next to the archive counts the same buildings by source (the pipeline's own figures).
    const manifest = ARCHIVE.replace(/buildings\.pmtiles$/, 'manifest.json');
    const want = existsSync(manifest) ? (JSON.parse(readFileSync(manifest, 'utf8')).buildings?.stats?.height_src_n as Record<string, number> | undefined) : undefined;
    if (want) for (const k of HEIGHT_CLASSES) expect(classes[k], `buildings with source ${k}`).toBe(want[k] ?? 0);
  }, 120_000);

  it('keeps every view under the budget, at each cube and each zoom', () => {
    for (const chosen of VOXEL_SIZES) for (const zoom of [16, 15, 14, 13, 12]) {
      const t0 = performance.now(), v = view(CENTER[0], CENTER[1], zoom, chosen), c = viewCounts(v.chunks), ms = performance.now() - t0;
      console.info(`voxels Cluj: Piata Unirii, cube chosen ${chosen} m, zoom ${zoom}: cube drawn ${v.size} m, ${v.chunks.length} chunks, ${c.total} instances (${VOXEL_KINDS.map((k) => `${k} ${c.instances[k]}`).join(', ')}), ${HEIGHT_CLASSES.reduce((a, k) => a + c.cubes[k], 0)} building cubes, buffers ${(instanceBytes(c.total) / 1048576).toFixed(2)} MB, cells without terrain ${c.flat}, built in ${ms.toFixed(0)} ms`);
      expect(c.total).toBeLessThanOrEqual(VIEW_BUDGET);
      expect(c.flat).toBe(0);
    }
  }, 120_000);

  it('finds the heaviest view of the whole city per cube, still under the budget', () => {
    for (const size of LOD_SIZES) {
      const side = size * CHUNK, r = at(size), counts = new Map<string, number>();
      const cx0 = Math.floor(bounds.x0 / side), cx1 = Math.ceil(bounds.x1 / side), cy0 = Math.floor(bounds.y0 / side), cy1 = Math.ceil(bounds.y1 / side);
      let city = 0;
      for (let cy = cy0; cy < cy1; cy += 1) for (let cx = cx0; cx < cx1; cx += 1) { const c = viewCounts([buildChunk(size, cx, cy, world, r.idx.get(chunkKey(cx, cy)), base.buildings)]).total; counts.set(chunkKey(cx, cy), c); city += c; }
      let worst = 0, where = '';
      for (let cy = cy0; cy < cy1; cy += 1) for (let cx = cx0; cx < cx1; cx += 1) {
        let n = 0;
        for (let j = -VIEW_RADIUS; j <= VIEW_RADIUS; j += 1) for (let i = -VIEW_RADIUS; i <= VIEW_RADIUS; i += 1) n += counts.get(chunkKey(cx + i, cy + j)) ?? 0;
        if (n > worst) { worst = n; where = frame.toLngLat((cx + 0.5) * side, (cy + 0.5) * side).map((v) => v.toFixed(4)).join(', '); }
      }
      console.info(`voxels Cluj: cube ${size} m: built cells ${r.raster.cells.size}, the whole city would be ${city} instances (${(instanceBytes(city) / 1048576).toFixed(1)} MB); the heaviest view ${worst} instances (${(instanceBytes(worst) / 1048576).toFixed(2)} MB) round ${where}`);
      expect(worst).toBeLessThanOrEqual(VIEW_BUDGET);
    }
  }, 300_000);

  it('draws the same bytes for the same camera from the data read in another order', () => {
    const digest = (v: ReturnType<typeof view>) => { const h = createHash('sha256'); for (const k of VOXEL_KINDS) { const m = mergeKind(v.chunks, k); h.update(Buffer.from(m.array.buffer, 0, m.count * 16)); } return h.digest('hex'); };
    const a = digest(view(CENTER[0], CENTER[1], 15, 10));
    const again = rasterize([...pieces].reverse()), r = coarsen(again, 10), idx = byChunk(r), [x, y] = frame.toLocal(CENTER[0], CENTER[1]);
    const h = createHash('sha256'), chunks = viewChunks(x, y, 10, bounds).map(([cx, cy]) => buildChunk(10, cx, cy, world, idx.get(chunkKey(cx, cy)), again.buildings));
    for (const k of VOXEL_KINDS) { const m = mergeKind(chunks, k); h.update(Buffer.from(m.array.buffer, 0, m.count * 16)); }
    expect(h.digest('hex')).toBe(a);
    console.info(`voxels Cluj: the view at zoom 15, 10 m cubes, sha256 ${a.slice(0, 16)}`);
  }, 120_000);
});
