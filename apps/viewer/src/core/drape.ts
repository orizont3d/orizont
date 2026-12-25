// The roads, the paved areas, the bridges and the water on the 3D terrain, neither floating over it nor buried under
// it. MapLibre drapes its own line and fill layers on the terrain; what does not drape is what we build ourselves:
// - a MapLibre fill-extrusion stands at the terrain's height at its CENTROID only (its base 10 m lower when the base is
//   0), so a thin, long extrusion (a sidewalk, a kerb band) is a flat slab: a wall where the street goes downhill,
//   under the ground where it climbs. On the terrain such layers are drawn as plain fills (draped), not extruded.
// - a Three.js mesh sits at the heights we give it: each vertex at its ground (with the terrain's exaggeration, as
//   queryTerrainElevation gives it), a big polygon cut into small triangles first so its inside follows the relief.
// - a bridge does not follow the ground under it (the valley, the river): its deck runs straight from the ground at its
//   one end to the ground at the other, raised by its own lift; a tunnel is not drawn on the surface at all.
// Prior art: MapLibre terrain (lines / fills draped, fill-extrusion at the centroid), Mapbox GL v3 (draped 2D layers,
// elevated roads and bridges in Standard), Cesium (`HeightReference.CLAMP_TO_GROUND`, `ClassificationType.TERRAIN`),
// deck.gl TerrainExtension (`terrainDrawMode: 'drape' | 'offset'`).
// Pure; tested (core/drape.test.ts).

/** The map's terrain as a key: its source and exaggeration (another exaggeration = other heights), 'flat' without one. */
export function terrainKey(t: { source?: string; exaggeration?: number } | null | undefined): string {
  return t ? `${t.source ?? ''}:${t.exaggeration ?? 1}` : 'flat';
}

/** The layer type for a thin extrusion (sidewalks, kerbs: centimetres high): a fill on the terrain, where an extrusion
 *  would be a slab at its centroid's height, else the extrusion. */
export function thinLayerType(terrainOn: boolean): 'fill' | 'fill-extrusion' {
  return terrainOn ? 'fill' : 'fill-extrusion';
}

/** Cumulative length (local metres) at each vertex of a line. */
export function along(pts: readonly (readonly [number, number])[]): number[] {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return out;
}

/** A bridge's deck height at each vertex: straight from the ground at its first end (`a`) to the ground at its last
 *  (`b`) by the distance along it, plus `lift`; null when an end's ground is not known yet (null over wrong: the deck
 *  is not drawn on the valley floor while the terrain's tiles come). */
export function bridgeProfile(pts: readonly (readonly [number, number])[], a: number | null, b: number | null, lift = 0): number[] | null {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b) || pts.length === 0) return null;
  const s = along(pts), L = s[s.length - 1];
  return s.map((d) => (L > 0 ? a + ((b - a) * d) / L : (a + b) / 2) + lift);
}

/** The heights of a road line: per vertex from its ground, a bridge's from its two ends (bridgeProfile), a tunnel's none
 *  (it is not drawn on the surface). `ground` gives null where the DEM is not in yet; `fallback` stands in for it
 *  (the layers that drew 0 before keep their fallback, only the bridges and tunnels change). */
export function roadHeights(pts: readonly (readonly [number, number])[], lngLat: readonly (readonly [number, number])[], brunnel: string | null | undefined,
  ground: (lng: number, lat: number) => number | null, fallback = 0): number[] | null {
  if (brunnel === 'tunnel') return null;
  if (brunnel === 'bridge' && lngLat.length >= 2) {
    const first = lngLat[0], last = lngLat[lngLat.length - 1];
    const prof = bridgeProfile(pts, ground(first[0], first[1]), ground(last[0], last[1]));
    if (prof) return prof;
  }
  return lngLat.map(([x, y]) => ground(x, y) ?? fallback);
}

/** Triangles (x, y per vertex, three vertices each) cut until no edge is longer than `maxEdge` metres (the longest
 *  edge halved), so a mesh laid on the terrain bends with it inside a big polygon, not only at its corners. `cap`
 *  bounds the triangles made (a square of a few hectares stays a few thousand). */
export function subdivide(tris: readonly number[], maxEdge: number, cap = 200_000): number[] {
  const out: number[] = [];
  const stack: number[][] = [];
  for (let i = 0; i + 5 < tris.length; i += 6) stack.push(tris.slice(i, i + 6) as number[]);
  const max2 = maxEdge * maxEdge;
  while (stack.length) {
    const t = stack.pop()!;
    const [ax, ay, bx, by, cx, cy] = t;
    const ab = (bx - ax) ** 2 + (by - ay) ** 2, bc = (cx - bx) ** 2 + (cy - by) ** 2, ca = (ax - cx) ** 2 + (ay - cy) ** 2;
    const m = Math.max(ab, bc, ca);
    if (m <= max2 || out.length / 6 + stack.length >= cap) { out.push(...t); continue; }
    if (m === ab) { const mx = (ax + bx) / 2, my = (ay + by) / 2; stack.push([ax, ay, mx, my, cx, cy], [mx, my, bx, by, cx, cy]); }
    else if (m === bc) { const mx = (bx + cx) / 2, my = (by + cy) / 2; stack.push([ax, ay, bx, by, mx, my], [ax, ay, mx, my, cx, cy]); }
    else { const mx = (cx + ax) / 2, my = (cy + ay) / 2; stack.push([ax, ay, bx, by, mx, my], [mx, my, bx, by, cx, cy]); }
  }
  return out;
}

/** Heights for the vertices of flat (x, y) triangles: `ground` at each vertex plus `lift`; null if any ground is not
 *  known yet (the mesh waits for the terrain rather than being drawn at 0, hundreds of metres under Cluj). */
export function drapeHeights(xy: readonly number[], ground: (x: number, y: number) => number | null, lift: number): number[] | null {
  const z: number[] = [];
  for (let i = 0; i + 1 < xy.length; i += 2) {
    const g = ground(xy[i], xy[i + 1]);
    if (g === null || !Number.isFinite(g)) return null;
    z.push(g + lift);
  }
  return z;
}

/** The ground of a bridge's way as `ground` would give it, but straight between the ground at its two ends: a point is
 *  projected on the chord from the first end to the last (lng / lat, the longitude scaled by the latitude) and takes
 *  the height there. For the layers that ask the ground point by point (the cars' lanes, offset from the way). */
export function chordGround(coords: readonly (readonly [number, number])[], ground: (lng: number, lat: number) => number): (lng: number, lat: number) => number {
  const [ax, ay] = coords[0], [bx, by] = coords[coords.length - 1];
  const ga = ground(ax, ay), gb = ground(bx, by), k = Math.cos((ay * Math.PI) / 180);
  const dx = (bx - ax) * k, dy = by - ay, d2 = dx * dx + dy * dy;
  return (lng, lat) => {
    const t = d2 > 0 ? Math.min(1, Math.max(0, (((lng - ax) * k) * dx + (lat - ay) * dy) / d2)) : 0.5;
    return ga + (gb - ga) * t;
  };
}

// Buildings on a slope. MapLibre 6.13 has no `fill-extrusion-base-alignment` (Mapbox GL v3 has it): its extrusion
// stands at the terrain's height at the footprint's CENTROID (the mean of the outer ring's vertices), a ground-level
// foot 10 m lower (the "basement"), the roof flat at centroid + height. A long building on a slope then shows a
// floating wall on its low side once the drop from the centroid passes 10 m (with the exaggeration), or goes into the
// hill on its high side. The rule here, for the volumes we build ourselves (Three):
// - the foot at the LOWEST ground under the footprint (sampled along its outline), a little under it (FOOT_SINK), never
//   above the 10 m basement MapLibre gives on flat ground: the wall meets the slope on every side;
// - the roof at the lowest ground + the height (OSM Simple 3D Buildings: `height` is measured from the lowest point
//   with ground contact), but never less than min(height, ROOF_CLEAR) over the HIGHEST ground: a building on a steep
//   slope does not vanish into the hill (a display guard on a coarse DEM, not a new height).
// Without terrain (no samples) nothing changes. Prior art: Mapbox GL v3 `fill-extrusion-base-alignment: terrain`
// / `fill-extrusion-height-alignment: flat`, Cesium (extruded polygons over terrain with `CLAMP_TO_GROUND`),
// deck.gl TerrainExtension (`offset`: one height per object).

/** How far under the lowest ground the foot goes (m), so the DEM's interpolation never shows a sliver of sky. */
export const FOOT_SINK = 0.5;
/** The least of a building that stays over its highest ground (m), or its whole height when lower. */
export const ROOF_CLEAR = 3;
/** MapLibre's basement under a ground-level extrusion on the terrain (m), from its fill_extrusion vertex shader. */
export const ML_BASEMENT = 10;

/** Points along a ring (lng / lat, closed or not) where its ground is asked: every vertex and, on an edge longer
 *  than `step` metres, points between, at most `cap` (spread over the ring); a long wall's middle is not skipped. */
export function outlineSamples(ring: readonly (readonly [number, number])[], step = 15, cap = 32): [number, number][] {
  const n = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.length - 1 : ring.length;
  if (n === 0) return [];
  const k = Math.cos((ring[0][1] * Math.PI) / 180), M = 111_320;
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % n];
    out.push([ax, ay]);
    if (n < 2) break;
    const len = Math.hypot((bx - ax) * k * M, (by - ay) * M), parts = Math.ceil(len / step - 1e-6);
    for (let j = 1; j < parts; j++) out.push([ax + ((bx - ax) * j) / parts, ay + ((by - ay) * j) / parts]);
  }
  if (out.length <= cap) return out;
  const s = out.length / cap;
  return Array.from({ length: cap }, (_, i) => out[Math.floor(i * s)]);
}

/** The lowest and the highest of the grounds given (nulls and NaN left out); null when none is known. */
export function groundRange(grounds: readonly (number | null | undefined)[]): { lo: number; hi: number } | null {
  let lo = Infinity, hi = -Infinity;
  for (const g of grounds) if (g != null && Number.isFinite(g)) { if (g < lo) lo = g; if (g > hi) hi = g; }
  return lo <= hi ? { lo, hi } : null;
}

/** The foot and the roof (absolute heights, the terrain's exaggeration in `lo` / `hi` as queryTerrainElevation gives
 *  them) of a volume with `height` and `base` (metres above its ground) over ground from `lo` to `hi`. A raised part
 *  (base > 0) stands its base over the lowest ground. Without terrain (`range` null): the flat map's 0 + base / height. */
export function seatOnSlope(range: { lo: number; hi: number } | null, height: number, base = 0): { foot: number; roof: number; ground: number } {
  const h = Math.max(0, height), b = Math.max(0, base);
  if (!range) return { foot: b, roof: h, ground: 0 };
  const { lo, hi } = range;
  const roof = Math.max(lo + h, hi + Math.min(h - b, ROOF_CLEAR));
  const foot = b > 0 ? Math.min(lo + b, roof) : Math.min(lo - FOOT_SINK, hi - ML_BASEMENT);
  return { foot, roof, ground: lo };
}

/** How many metres a MapLibre fill-extrusion with a ground-level foot floats over the lowest ground of its footprint
 *  (0 = it meets the slope): its foot is the centroid's ground less the 10 m basement, which no paint property can
 *  lower in 6.13. For the reports: what is left to the pipeline (cutting such footprints) or to the Three volumes. */
export function extrusionGap(range: { lo: number; hi: number } | null, centroidGround: number | null): number {
  if (!range || centroidGround == null || !Number.isFinite(centroidGround)) return 0;
  return Math.max(0, centroidGround - ML_BASEMENT - range.lo);
}

/** The point MapLibre takes a fill-extrusion's ground at: the mean of its outer ring's vertices (the closing one left
 *  out), as its FillExtrusionBucket does; what a layer drawn on its walls (the roofs) must stand on to meet them. */
export function extrusionCentroid(ring: readonly (readonly [number, number])[]): [number, number] | null {
  const n = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.length - 1 : ring.length;
  if (n === 0) return null;
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) { x += ring[i][0]; y += ring[i][1]; }
  return [x / n, y / n];
}
