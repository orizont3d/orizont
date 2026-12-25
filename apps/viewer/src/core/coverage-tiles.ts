// Raster tiles clipped to their source's coverage polygon.
// A tile wholly outside the polygon is never requested (an empty tile instead), a tile across its edge is cut along it,
// and the white a server paints where it has no data (JPEG has no transparency) is made transparent on the edge tiles,
// so a national orthophoto stops at its border instead of covering the neighbour with blank tiles. With it, the
// orthophoto comes in over the satellite base by a cross-fade over one zoom level (its minzoom to minzoom + 1) instead
// of a hard switch. Pure here (tile maths, the polygon tests, the white key, the URLs, the fade); map/coverage-tiles.ts
// is the protocol.

const R = 6378137, HALF = Math.PI * R;

/** Web Mercator bounds of tile z/x/y, metres: [minX, minY, maxX, maxY] (a WMS bbox in EPSG:3857). */
export function tileBounds3857(z: number, x: number, y: number): [number, number, number, number] {
  const span = (2 * HALF) / 2 ** z, minX = -HALF + x * span, maxY = HALF - y * span;
  return [minX, maxY - span, minX + span, maxY];
}

/** Lon / lat bounds of tile z/x/y: [west, south, east, north]. */
export function tileBoundsLonLat(z: number, x: number, y: number): [number, number, number, number] {
  const n = 2 ** z, lon = (i: number) => (i / n) * 360 - 180;
  const lat = (j: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * j) / n))) * 180) / Math.PI;
  return [lon(x), lat(y + 1), lon(x + 1), lat(y)];
}

/** Pixel position of a lon / lat inside tile z/x/y drawn at `size` pixels. */
export function lonLatToTilePx(lon: number, lat: number, z: number, x: number, y: number, size: number): [number, number] {
  const n = 2 ** z, s = Math.sin((lat * Math.PI) / 180);
  const wx = ((lon + 180) / 360) * n, wy = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
  return [(wx - x) * size, (wy - y) * size];
}

export type Ring = [number, number][];

export function pointInRing([px, py]: [number, number], ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const segmentsCross = (a: [number, number], b: [number, number], c: [number, number], d: [number, number]) => {
  const o = (p: [number, number], q: [number, number], r: [number, number]) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};

/** Where a box [w, s, e, n] stands against a ring: 'inside', 'outside' or 'partial'. Partial when a vertex of the ring
 *  is in the box, when an edge of the ring crosses an edge of the box, or when the corners disagree. */
export function boxVsRing(box: [number, number, number, number], ring: Ring): 'inside' | 'outside' | 'partial' {
  const [w, s, e, n] = box;
  for (const [x, y] of ring) if (x >= w && x <= e && y >= s && y <= n) return 'partial';
  const c: [number, number][] = [[w, s], [e, s], [e, n], [w, n]];
  const inC = c.map((p) => pointInRing(p, ring));
  if (inC.some(Boolean) && !inC.every(Boolean)) return 'partial';
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) for (let k = 0; k < 4; k++) if (segmentsCross(ring[j], ring[i], c[k], c[(k + 1) % 4])) return 'partial';
  return inC[0] ? 'inside' : 'outside';
}

/** Against several rings (a multipolygon's outer rings; holes are not cut): inside one = inside, outside all = outside. */
export function boxVsRings(box: [number, number, number, number], rings: Ring[]): 'inside' | 'outside' | 'partial' {
  let partial = false;
  for (const r of rings) { const v = boxVsRing(box, r); if (v === 'inside') return 'inside'; if (v === 'partial') partial = true; }
  return partial ? 'partial' : 'outside';
}

/** The margin around a tile, degrees (~1.5-2 km): wider than a simplified border's error, so a tile that only looks
 *  inside is still treated as an edge tile (its white keyed out). */
export const EDGE_DEG = 0.02;

/** A tile against the coverage: 'outside' (not requested), 'inside' (as served), 'partial' (cut along the polygon and the
 *  white keyed out) or 'near' (inside but within EDGE_DEG of the border: the white keyed out, no cut). */
export function tileWhere(z: number, x: number, y: number, rings: Ring[], edge = EDGE_DEG): 'inside' | 'outside' | 'partial' | 'near' {
  const [w, s, e, n] = tileBoundsLonLat(z, x, y);
  const wide = boxVsRings([w - edge, s - edge, e + edge, n + edge], rings);
  if (wide !== 'partial') return wide;
  const tight = boxVsRings([w, s, e, n], rings);
  return tight === 'inside' ? 'near' : tight;
}

/** Near-white made transparent, in place (RGBA bytes): a server's no-data fill. `min` is the lowest channel counted as white. */
export function keyOutWhite(data: Uint8ClampedArray | Uint8Array, min = 249): number {
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] >= min && data[i + 1] >= min && data[i + 2] >= min && data[i + 3] !== 0) { data[i + 3] = 0; n++; }
  return n;
}

/** The outer rings of a GeoJSON Polygon / MultiPolygon, Feature or FeatureCollection (holes left out). */
export function ringsOf(g: unknown): Ring[] {
  const out: Ring[] = [];
  const walk = (o: { type?: string; features?: unknown[]; geometry?: unknown; coordinates?: unknown }) => {
    if (!o) return;
    if (o.type === 'FeatureCollection') (o.features ?? []).forEach((f) => walk(f as never));
    else if (o.type === 'Feature') walk(o.geometry as never);
    else if (o.type === 'Polygon') out.push((o.coordinates as Ring[])[0]);
    else if (o.type === 'MultiPolygon') for (const p of o.coordinates as Ring[][]) out.push(p[0]);
  };
  walk(g as never);
  return out;
}

/** An XYZ template's URL for a tile. */
// `{bbox-epsg-3857}` too, for an ArcGIS MapServer `export` (the MApN orthophoto, OI_View).
export const xyzUrl = (template: string, z: number, x: number, y: number) => template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)).replace('{bbox-epsg-3857}', () => tileBounds3857(z, x, y).join(','));

/** A WMS 1.3.0 GetMap for a tile in EPSG:3857: JPEG inside, PNG with transparency on the edge (the server's own coverage
 *  edge is then exact and nothing is keyed). */
export function wmsUrl(base: string, layer: string, z: number, x: number, y: number, size: number, edge = false): string {
  return `${base}${base.includes('?') ? '&' : '?'}service=WMS&request=GetMap&version=1.3.0&layers=${encodeURIComponent(layer)}&styles=` +
    `&crs=EPSG:3857&bbox=${tileBounds3857(z, x, y).join(',')}&width=${size}&height=${size}` +
    (edge ? '&format=image/png&transparent=true' : '&format=image/jpeg');
}

/** The cross-fade over one zoom level: the layer's opacity from 0 at `minzoom` to `opacity` at `minzoom + 1`. */
export const crossfadeOpacity = (minzoom: number, opacity = 1) => ['interpolate', ['linear'], ['zoom'], minzoom, 0, minzoom + 1, opacity];
