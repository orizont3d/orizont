// The voxel board's footprints (map/voxels.ts), read from the place's `buildings` archive without the map, so the
// checks read the same pieces from the same file.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { PMTiles } from 'pmtiles';
import type { FootprintPiece } from '../core/voxels';

export const TILE_ZOOM = 14;
type Pt = [number, number];
const tileOf = (lng: number, lat: number, z: number): Pt => {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
};

/** Every footprint of the archive at zoom 14 (or its nearest zoom), as pieces in the local frame, tile by tile in a
 *  fixed order. A building cut by tile edges comes as several pieces with one id. */
export async function readFootprints(pm: PMTiles, toLocal: (lng: number, lat: number) => Pt): Promise<FootprintPiece[]> {
  const h = await pm.getHeader(), z = Math.max(h.minZoom, Math.min(TILE_ZOOM, h.maxZoom));
  const [x0, y0] = tileOf(h.minLon, h.maxLat, z), [x1, y1] = tileOf(h.maxLon, h.minLat, z);
  const jobs: Promise<FootprintPiece[]>[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) jobs.push((async () => {
    const t = await pm.getZxy(z, x, y), out: FootprintPiece[] = [];
    if (!t?.data) return out;
    const l = new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.buildings;
    for (let i = 0; l && i < l.length; i++) {
      const f = l.feature(i), p = f.properties, id = p.id === undefined || p.id === null ? '' : String(p.id);
      if (!id) continue;
      const g = f.toGeoJSON(x, y, z).geometry;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const poly of polys) out.push({ id, h: typeof p.h === 'number' ? p.h : null, src: typeof p.h_src === 'string' ? p.h_src : null, rings: poly.map((r) => r.map((q) => toLocal(q[0], q[1]))) });
    }
    return out;
  })());
  return (await Promise.all(jobs)).flat();
}
