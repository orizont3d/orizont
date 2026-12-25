// The divisions reader (core/h3-divisions.ts) over our Romania cut of the Overture divisions (release 2026-11-18.0),
// the local file of data/_global/overture-divisions/. The app never reads tiles.overturemaps.org: the file is the one we mirror.
import { existsSync } from 'node:fs';
import { open as fsOpen } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import type { RangeResponse, Source } from 'pmtiles';
import { DivisionsReader, divisionFeatures, MAX_DIVISION_TILES } from './h3-divisions';
import { geometryKm2, type AreaGeometry } from './h3-figures';

const FILE = new URL('../../../../data/_global/overture-divisions/ro-1169-2026-11-18.0.pmtiles', import.meta.url).pathname;
const HAVE = existsSync(FILE);

class FileRanges implements Source {
  ranges: { offset: number; length: number }[] = [];
  getKey() { return FILE; }
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    this.ranges.push({ offset, length });
    const fh = await fsOpen(FILE, 'r');
    try { const b = Buffer.alloc(length); const { bytesRead } = await fh.read(b, 0, length, offset); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + bytesRead) as ArrayBuffer }; } finally { await fh.close(); }
  }
}
const reader = () => { const src = new FileRanges(); return { src, r: new DivisionsReader('file://divisions', () => src) }; };

describe.skipIf(!HAVE)('the UAT that holds a click, from the Romania divisions file', () => {
  it('Floresti: the UAT polygon, whole, read across the tiles it spans', async () => {
    const { r, src } = reader();
    const d = await r.find(46.7479, 23.4905);
    expect(d).not.toBeNull();
    expect(d!.name).toBe('Florești');
    expect(d!.boundary.set).toBe('overture-divisions-v1');
    expect(d!.subtype).toBe('county');
    expect(d!.zoom).toBe(12);
    expect(d!.tiles).toBeGreaterThan(1);
    expect(d!.tiles).toBeLessThanOrEqual(MAX_DIVISION_TILES);
    expect(d!.requests).toBe(src.ranges.length);
    const km2 = geometryKm2(d!.boundary.geometry as AreaGeometry);
    expect(km2).toBeGreaterThan(30);
    expect(km2).toBeLessThan(90);
  });
  it('Cluj centre: Cluj-Napoca, a larger UAT than Floresti, and the same point always gives the same polygon', async () => {
    const a = await reader().r.find(46.7712, 23.5923);
    const b = await reader().r.find(46.7712, 23.5923);
    expect(a?.name).toBe('Cluj-Napoca');
    expect(JSON.stringify(a?.boundary)).toBe(JSON.stringify(b?.boundary));
    const km2 = geometryKm2(a!.boundary.geometry as AreaGeometry);
    // Cluj-Napoca is about 180 km2; the parts overlap by the tiles' buffer, so the sum of the parts reads a little over
    // (the cells of an area are counted once, from a set, not from this sum)
    expect(km2).toBeGreaterThan(170);
    expect(km2).toBeLessThan(200);
  });
  it('a point outside the file (Bontida, east of 23.75 E) has no polygon: the caller keeps its circle', async () => {
    expect(await reader().r.find(46.9109, 23.8139)).toBeNull();
  });
  it('a second click in the same UAT reads no new tile', async () => {
    const { r, src } = reader();
    await r.find(46.7479, 23.4905);
    const n = src.ranges.length;
    expect((await r.find(46.752, 23.495))?.name).toBe('Florești');
    expect(src.ranges.length).toBe(n);
  });
  it('a file that cannot be read gives null, never an error', async () => {
    const dead: Source = { getKey: () => 'dead', getBytes: async () => { throw new Error('404'); } };
    expect(await new DivisionsReader('x', () => dead).find(46.7, 23.5)).toBeNull();
  });
});

describe('the two layouts of a division tile', () => {
  it('a tile with no layer of ours is empty, not an error', () => {
    // an empty vector tile (no layers) is zero bytes of protobuf
    expect(divisionFeatures(new Uint8Array(0), 0, 0, 0)).toEqual([]);
  });
});
