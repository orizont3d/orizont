// The roofs of the busiest z14 tile of Cluj (the centre, 9265/5777) built from the real
// buildings tile, the inferred gables of unknown height included (they stand on UNKNOWN_H as their walls do). Budget:
// ROOF_TILE_MS, a fifth of a second; the browser builds at most once every REBUILD_MS (three/rebuild.ts), so a tile's
// worth of roofs is a short hitch, not a frozen page. Printed: the roofs, the vertices, the milliseconds.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { drawnHeight, drawnRoof, drawnRoofH } from '../core/building-look';
import { fxOffOf } from '../map/three-layers';
import { buildRoof, type RoofBuffers } from './roofs';
import { REBUILD_MS } from './rebuild';

const ROOF_TILE_MS = 200;
const file = new URL('../../../../data/cluj-napoca/buildings.pmtiles', import.meta.url);

describe('the roofs within their budget', () => {
  it.skipIf(!existsSync(file))(`the centre's z14 tile: every roof built in under ${ROOF_TILE_MS} ms`, async () => {
    const buf = readFileSync(file);
    const pm = new PMTiles({ getKey: () => 'b', getBytes: async (o: number, l: number) => ({ data: buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + l) }) } as never);
    const t = await pm.getZxy(14, 9265, 5777);
    const l = new VectorTile(new PbfReader(new Uint8Array(t!.data))).layers.buildings;
    const lng = 23.5826, lat = 46.7712, kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110574;
    const feats = Array.from({ length: l.length }, (_, i) => l.feature(i).toGeoJSON(9265, 5777, 14));
    const out: RoofBuffers = { positions: [], kinds: [], uvs: [] };
    let roofs = 0, inferred = 0;
    const ridges: number[] = [];
    const t0 = performance.now();
    for (const f of feats) {
      const p = f.properties as Record<string, unknown>;
      const h = typeof p.h === 'number' || (drawnRoof(p.roof) && p.roof_src === 'inferred') ? drawnHeight(p) : null, rh = drawnRoofH(p);
      if (!h || !drawnRoof(p.roof) || !(rh > 0)) continue;
      if (p.roof_src === 'inferred' && typeof p.h !== 'number') ridges.push(h);
      const g = f.geometry as { type: string; coordinates: number[][][] | number[][][][] };
      const polys = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []) as number[][][][];
      const a = (Number(p.rf_a) * Math.PI) / 180;
      const frame = typeof p.rf_x === 'number' ? { cx: (Number(p.rf_x) - lng) * kx, cy: (Number(p.rf_y) - lat) * ky, ux: Math.cos(a), uy: Math.sin(a), L: Number(p.rf_l), W: Number(p.rf_w) } : undefined;
      for (const poly of polys) { buildRoof(poly[0].map(([x, y]) => [(x - lng) * kx, (y - lat) * ky] as [number, number]), h - rh, rh, String(p.roof), out, frame); roofs++; }
      if (p.roof_src === 'inferred') inferred++;
    }
    const ms = performance.now() - t0;
    ridges.sort((a, b) => a - b);
    console.info(`roof budget: the inferred gables without a height ridge at ${ridges[ridges.length >> 1]} m (median of ${ridges.length})`);
    console.info(`roof budget: ${feats.length} pieces, ${roofs} roofs (${inferred} inferred), ${out.positions.length / 3} vertices, built in ${ms.toFixed(0)} ms (budget ${ROOF_TILE_MS} ms, rebuilt at most every ${REBUILD_MS} ms)`);
    expect(roofs).toBeGreaterThan(500);
    expect(ms).toBeLessThan(ROOF_TILE_MS);
  });
  it('&fxoff=roofs,facades,trees turns those layers off from the link', () => {
    expect([...fxOffOf('?story=x&fxoff=roofs,facades,trees')].sort()).toEqual(['facades', 'roofs', 'trees']);
    expect(fxOffOf('?story=x').size).toBe(0);
  });
});
