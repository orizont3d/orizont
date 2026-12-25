// The administrative polygon that holds a click, read in the browser from the Overture divisions PMTiles that we
// mirror on our data host (`_global/overture-divisions-v1/planet.pmtiles`, the 20.3 GB file of release 2026-11-18.0).
// Never from tiles.overturemaps.org: the app reads only our host. By `bytes=N-M` ranges.
//
// The tile that holds the click (the deepest zoom of the file, z12) names the smallest division that holds it (the pure
// choice of core/loc-boundary.ts: locality, administrative unit, county; never a bare country). A division cut by tile
// edges arrives in parts: the neighbouring tiles are read where a part runs past the tile's edge, up to MAX_TILES, else
// one zoom coarser (a simplified outline, still the same division). Where nothing holds the point there is no polygon
// (null): the caller keeps its 2 km circle, named as a circle.
//
// Two layouts are read: our Romania cut (layer `divisions`, property `name`) and Overture's own planet file (layer
// `division_area`: `@name`, `division_id`, `is_land`, `is_territorial`).
import { FetchSource, PMTiles, type Source } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { locBoundary as pickBoundary, type DivisionFeature, type DivisionGeometry } from './loc-boundary';
import type { LocBoundaryInput, LocGeometry } from './loc-place';

export const DIVISION_LAYERS = ['division_area', 'divisions'] as const;
export const MAX_DIVISION_TILES = 12;
export const DIVISIONS_TIMEOUT_MS = 8000;
export type OpenSource = (url: string) => Source;

export interface FoundDivision {
  boundary: LocBoundaryInput;
  id: string; name: string; subtype: string;
  /** The zoom the outline was read at (12 = full detail) and the tiles it took. */
  zoom: number; tiles: number;
  /** Range requests made (header and directories included). */
  requests: number;
}

const lonLatToTile = (lon: number, lat: number, z: number) => {
  const n = 2 ** z, s = Math.sin((Math.max(-85.0511287798, Math.min(85.0511287798, lat)) * Math.PI) / 180);
  return { x: Math.max(0, Math.min(n - 1, Math.floor(((lon + 180) / 360) * n))), y: Math.max(0, Math.min(n - 1, Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n))) };
};
const tileLon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const tileLat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

const nameOf = (p: Record<string, unknown>): string | null => {
  for (const k of ['@name', 'name']) if (typeof p[k] === 'string' && (p[k] as string).trim()) return (p[k] as string).trim();
  if (typeof p.names === 'string') { try { const n = JSON.parse(p.names) as { primary?: unknown }; if (typeof n.primary === 'string' && n.primary.trim()) return n.primary.trim(); } catch { /* not json */ } }
  return null;
};

/** The features of a division tile as locBoundary reads them (lon / lat), sea areas and unnamed ones left out. */
export function divisionFeatures(data: Uint8Array, x: number, y: number, z: number): DivisionFeature[] {
  const vt = new VectorTile(new PbfReader(data));
  const out: DivisionFeature[] = [];
  for (const layer of DIVISION_LAYERS) {
    const l = vt.layers[layer];
    if (!l) continue;
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i);
      if (f.type !== 3) continue;
      const p = f.properties as Record<string, unknown>;
      if (p.is_territorial === true || p.is_land === false) continue;
      const g = f.toGeoJSON(x, y, z).geometry as unknown as DivisionGeometry;
      const id = typeof p.division_id === 'string' ? p.division_id : p.id;
      const name = nameOf(p);
      if (g && (g.type === 'Polygon' || g.type === 'MultiPolygon') && name) out.push({ geometry: g, properties: { id, name, subtype: p.subtype, admin_level: p.admin_level, country: p.country } });
    }
  }
  return out;
}

export class DivisionsReader {
  requests = 0;
  private archive: PMTiles;
  private tiles = new Map<string, Promise<DivisionFeature[] | null>>();
  private timeoutMs: number;
  constructor(url: string, open: OpenSource = (u) => new FetchSource(u), timeoutMs = DIVISIONS_TIMEOUT_MS) {
    this.timeoutMs = timeoutMs;
    const inner = open(url);
    this.archive = new PMTiles({ getKey: () => inner.getKey(), getBytes: (o, l, s, e) => { this.requests++; return inner.getBytes(o, l, s, e); } });
  }

  private tile(z: number, x: number, y: number): Promise<DivisionFeature[] | null> {
    const key = `${z}/${x}/${y}`;
    let p = this.tiles.get(key);
    if (!p) {
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(this.timeoutMs) : undefined;
      p = this.archive.getZxy(z, x, y, signal).then((r) => (r ? divisionFeatures(new Uint8Array(r.data), x, y, z) : null));
      this.tiles.set(key, p);
      p.catch(() => this.tiles.delete(key));
      if (this.tiles.size > 64) this.tiles.delete(this.tiles.keys().next().value as string);
    }
    return p;
  }

  /** The division polygon that holds the point, or null (nothing holds it, or the file cannot be read). Never throws. */
  async find(lat: number, lon: number): Promise<FoundDivision | null> {
    const before = this.requests;
    try {
      const h = await this.archive.getHeader();
      for (let z = h.maxZoom; z >= h.minZoom; z -= 2) {
        const r = await this.collect(lat, lon, z);
        if (r === 'none') return null;
        if (r) return { ...r, requests: this.requests - before };
      }
      return null;
    } catch {
      return null;
    }
  }

  /** One zoom: the tile of the point, then the neighbours the division runs into. null = more than MAX tiles (try coarser); 'none' = no division holds the point. */
  private async collect(lat: number, lon: number, z: number): Promise<Omit<FoundDivision, 'requests'> | 'none' | null> {
    const start = lonLatToTile(lon, lat, z);
    const seen = new Set<string>([`${start.x}/${start.y}`]);
    const features: DivisionFeature[] = [];
    const first = (await this.tile(z, start.x, start.y)) ?? [];
    features.push(...first);
    const pick = pickBoundary([lon, lat], features, null, 'en');
    if (pick.kind !== 'admin') return 'none';
    const id = pick.id;
    const queue: { x: number; y: number; feats: DivisionFeature[] }[] = [{ ...start, feats: first }];
    const n = 2 ** z;
    while (queue.length) {
      const t = queue.shift()!;
      const w = tileLon(t.x, z), e = tileLon(t.x + 1, z), no = tileLat(t.y, z), so = tileLat(t.y + 1, z);
      const out = { l: false, r: false, u: false, d: false };
      for (const f of t.feats) {
        if (f.properties.id !== id) continue;
        const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates as number[][][]] : (f.geometry.coordinates as number[][][][]);
        for (const poly of polys) for (const ring of poly) for (const [px, py] of ring) { if (px < w) out.l = true; if (px > e) out.r = true; if (py > no) out.u = true; if (py < so) out.d = true; }
      }
      const want: [number, number][] = [];
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
        if (!dx && !dy) continue;
        if ((dx < 0 && !out.l) || (dx > 0 && !out.r) || (dy < 0 && !out.u) || (dy > 0 && !out.d)) continue;
        want.push([t.x + dx, t.y + dy]);
      }
      for (const [x, y] of want) {
        const k = `${x}/${y}`;
        if (seen.has(k) || y < 0 || y >= n) continue;
        seen.add(k);
        if (seen.size > MAX_DIVISION_TILES) return null;
        const feats = (await this.tile(z, ((x % n) + n) % n, y)) ?? [];
        features.push(...feats);
        queue.push({ x, y, feats });
      }
    }
    const done = pickBoundary([lon, lat], features, null, 'en');
    if (done.kind !== 'admin') return 'none';
    return { boundary: { geometry: done.geometry as unknown as LocGeometry, set: 'overture-divisions-v1', name: done.name }, id: done.id, name: done.name, subtype: done.subtype, zoom: z, tiles: seen.size };
  }
}
