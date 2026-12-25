// The contours drawn outward from the valley's centre: over the height threshold of
// the rise, a disc grows from a centre point, the lines inside it drawn, the ones at its edge fading in.
// maplibre-contour gives a contour as one line per tile (kilometres long), so the disc would light it whole; here each
// tile's lines are cut into short pieces, each carrying `r`, its nearest distance in metres to the centre, and the
// tile is written back as a vector tile. The map then masks on ['get', 'r'], a plain property, frame by frame.
// Pure functions: the cut, the distance, the disc at progress k, the tile encoder (the map/ side does the fetching).
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader, PbfWriter } from 'pbf';

type Pt = { x: number; y: number };

/** Cut a line (tile units) into pieces of about `len` units, each sharing its first point with the previous one's
 *  last, so the line stays whole when every piece is drawn. A line shorter than `len` stays one piece. */
export function cutLine(line: Pt[], len: number): Pt[][] {
  if (line.length < 2) return [];
  const out: Pt[][] = [];
  let cur: Pt[] = [line[0]], acc = 0;
  for (let i = 1; i < line.length; i++) {
    acc += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y);
    cur.push(line[i]);
    if (acc >= len && i < line.length - 1) { out.push(cur); cur = [line[i]]; acc = 0; }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

/** A tile point (z/x/y, extent) as [lng, lat]. */
export function tileToLngLat(p: Pt, z: number, x: number, y: number, extent: number): [number, number] {
  const n = 2 ** z, wx = (x + p.x / extent) / n, wy = (y + p.y / extent) / n;
  return [wx * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * wy))) * 180) / Math.PI];
}

/** Great-circle distance in metres (haversine, the mean Earth radius). */
export function metres(a: [number, number], b: [number, number]): number {
  const R = 6371008.8, r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The disc's edge at progress k (eased as the height threshold, so the two climb together): 0 at the start, past
 *  `radius` by a whole fade at the end, so the farthest piece is fully drawn on the last frame. */
export const radialEdge = (k: number, radius: number, fade: number) => {
  const t = Math.min(1, Math.max(0, k)), e = 1 - (1 - t) * (1 - t);
  return (radius + fade) * e;
};

/** The fade's width: a fifth of the radius, at least 300 m. */
export const radialFade = (radius: number) => Math.max(300, radius * 0.2);

type Feat = { type: number; props: Record<string, number | string | boolean>; lines: Pt[][] };
type Layer = { name: string; extent: number; feats: Feat[] };

/** Decode a vector tile, cut its line features into pieces of ~1/32 of the tile, give each piece `r` (metres to
 *  `centre`, its nearest point), encode it again. Other geometry types pass through untouched. */
export function radialTile(buf: ArrayBuffer | Uint8Array, z: number, x: number, y: number, centre: [number, number], pieces = 32): Uint8Array {
  const vt = new VectorTile(new PbfReader(buf instanceof Uint8Array ? buf : new Uint8Array(buf)));
  const layers: Layer[] = [];
  for (const name of Object.keys(vt.layers)) {
    const l = vt.layers[name], feats: Feat[] = [];
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i), geom = f.loadGeometry() as Pt[][];
      const props = { ...f.properties } as Feat['props'];
      if (f.type !== 2) { feats.push({ type: f.type, props, lines: geom }); continue; }
      for (const line of geom) for (const piece of cutLine(line, l.extent / pieces)) {
        let r = Infinity;
        for (const p of piece) r = Math.min(r, metres(tileToLngLat(p, z, x, y, l.extent), centre));
        feats.push({ type: 2, props: { ...props, r: Math.round(r) }, lines: [piece] });
      }
    }
    layers.push({ name, extent: l.extent, feats });
  }
  return encodeTile(layers);
}

/** A minimal Mapbox Vector Tile 2.1 encoder for line features (points and rings written as they came, no ClosePath). */
export function encodeTile(layers: Layer[]): Uint8Array {
  const pbf = new PbfWriter();
  for (const layer of layers) pbf.writeMessage(3, writeLayer, layer);
  return pbf.finish();
}

function writeLayer(layer: Layer, pbf: PbfWriter) {
  pbf.writeVarintField(15, 2);
  pbf.writeStringField(1, layer.name);
  const keys: string[] = [], values: (number | string | boolean)[] = [];
  const keyIx = new Map<string, number>(), valIx = new Map<string, number>();
  for (const f of layer.feats) pbf.writeMessage(2, writeFeature, { f, keys, values, keyIx, valIx });
  for (const k of keys) pbf.writeStringField(3, k);
  for (const v of values) pbf.writeMessage(4, writeValue, v);
  pbf.writeVarintField(5, layer.extent);
}

function writeFeature(o: { f: Feat; keys: string[]; values: (number | string | boolean)[]; keyIx: Map<string, number>; valIx: Map<string, number> }, pbf: PbfWriter) {
  const tags: number[] = [];
  for (const [k, v] of Object.entries(o.f.props)) {
    let ki = o.keyIx.get(k);
    if (ki === undefined) { ki = o.keys.length; o.keys.push(k); o.keyIx.set(k, ki); }
    const vk = `${typeof v}:${v}`;
    let vi = o.valIx.get(vk);
    if (vi === undefined) { vi = o.values.length; o.values.push(v); o.valIx.set(vk, vi); }
    tags.push(ki, vi);
  }
  pbf.writePackedVarint(2, tags);
  pbf.writeVarintField(3, o.f.type);
  pbf.writePackedVarint(4, geometry(o.f.lines));
}

const zz = (n: number) => (n << 1) ^ (n >> 31);
function geometry(lines: Pt[][]): number[] {
  const out: number[] = [];
  let cx = 0, cy = 0;
  for (const line of lines) {
    if (!line.length) continue;
    out.push(1 | (1 << 3), zz(line[0].x - cx), zz(line[0].y - cy));
    cx = line[0].x; cy = line[0].y;
    if (line.length > 1) {
      out.push(2 | ((line.length - 1) << 3));
      for (let i = 1; i < line.length; i++) { out.push(zz(line[i].x - cx), zz(line[i].y - cy)); cx = line[i].x; cy = line[i].y; }
    }
  }
  return out;
}

function writeValue(v: number | string | boolean, pbf: PbfWriter) {
  if (typeof v === 'string') pbf.writeStringField(1, v);
  else if (typeof v === 'boolean') pbf.writeBooleanField(7, v);
  else if (!Number.isInteger(v)) pbf.writeDoubleField(3, v);
  else if (v < 0) pbf.writeSVarintField(6, v);
  else pbf.writeVarintField(5, v);
}
