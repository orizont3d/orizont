// The street at street level as a surface with a material, not a grey band: asphalt with its aggregate, the wheel
// tracks, patches and cracks, a sheen of the Sun (strongest against the light at the golden hour); the kerb as a real
// step 14 cm high with its contact shadow; the footway in slabs with antialiased joints; the markings box-filtered.
// Drawn by three/street-surface-layer.ts only at street zoom and near the camera; the basemap's street
// (core/street.ts streetLayers) stays under it and everywhere else. The markings keep the same rules as streetLayers
// (no new marking is invented); the zebras stay the basemap's own (OSM crossings), drawn over it. Pure numbers here;
// tested.

export const STREET_SURFACE = {
  enabled: false,
  /** The zoom from which the surface replaces the basemap's paint (faded in over the half zoom before it). >= 17.6. */
  fromZoom: 19,
  /** Metres around the camera that are built; the surface fades to the basemap's street over the last 30 %. */
  range: 320,
  /** The kerb's height (m) and the slabs' size (m). */
  kerbHeight: 0.14,
  slab: 0.5,
  /** The Sun's sheen on the asphalt, 0 (matte) to 2. */
  gloss: 1,
  /** How worn: wheel tracks, patches, cracks, paint wear; 0 = new asphalt. */
  wear: 1,
  /** The footway's width on each side (m; the vector tiles carry none: a typical Cluj-Napoca sidewalk, a model). */
  walkWidth: 1.75,
  /** sRGB, as drawn. */
  asphalt: '#6a6d70',
  footway: '#9c968c',
  kerb: '#a09c94',
  paint: '#ebe7dc',
  /** Roundabouts built as one ring (withRoundabout): centre (lng, lat), the ring's centre-line radius and half
   *  width (m). */
  roundabouts: [] as { at: [number, number]; r: number; hw: number }[],
  /** The stretches with their own width and lanes (core/road-profile.ts), for the asphalt and the cars. */
  profiles: [] as import('./road-profile').RoadProfile[],
  /** The lane store's file (core/lane-store.ts); within its radius the asphalt and the kerb are its lanes. '' = none.
 */
  lanes: '' as string,
};
export type StreetSurfaceLook = typeof STREET_SURFACE;

/** Bits of a line's markings (the rules of core/street.ts streetLayers). */
export const MARK = { centre: 1, lanes: 2, edges: 4, solid: 8 } as const;

/** The town
 *  dashes of the centre line and the lane lines, metres (dash 3, gap 6), and the rule for a continuous line. */
export const DASH = { on: 3, off: 6 } as const;
export const SOLID_RULE = { window: 30, turnDeg: 9, junction: 15 } as const;

/** Per segment of a polyline (local metres): true where the centre line is continuous. A segment is in a curve when
 *  the heading turns by more than `turnDeg` over the `window` metres around its middle (the sum of the turns at the
 *  vertices within half the window either way); and continuous within `junction` metres of a vertex flagged in
 *  `junctions` (where streets meet). Straight and away from junctions: dashed (false). Pure. */
export function centreSolid(coords: [number, number][], junctions: boolean[] = [], rule: { window: number; turnDeg: number; junction: number } = SOLID_RULE): boolean[] {
  const n = coords.length;
  if (n < 2) return [];
  const at: number[] = [0], head: number[] = [];
  for (let i = 1; i < n; i++) {
    const dx = coords[i][0] - coords[i - 1][0], dy = coords[i][1] - coords[i - 1][1];
    at.push(at[i - 1] + Math.hypot(dx, dy));
    head.push(Math.atan2(dy, dx));
  }
  // the turn at each inner vertex (degrees, absolute), 0 at the ends; a zero-length segment turns nothing
  const turn = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (at[i] - at[i - 1] < 1e-6 || at[i + 1] - at[i] < 1e-6) continue;
    let d = head[i] - head[i - 1];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    turn[i] = Math.abs(d) * 180 / Math.PI;
  }
  const half = rule.window / 2, out: boolean[] = [];
  for (let s = 0; s < n - 1; s++) {
    const mid = (at[s] + at[s + 1]) / 2;
    let sum = 0, nearJ = false;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(at[i] - mid);
      if (d < half) sum += turn[i];
      if (junctions[i] && Math.min(Math.abs(at[i] - at[s]), Math.abs(at[i] - at[s + 1]), d) <= rule.junction) nearJ = true;
    }
    out.push(nearJ || sum > rule.turnDeg);
  }
  return out;
}

/** The carriageway's
 *  half width and each side's footway at one point, so the footway's outer edge never enters a building. `clearL` /
 *  `clearR`: metres from the axis to the nearest building on each side (Infinity: none within reach). The carriageway
 *  narrows (both sides alike, never under `minHw`) so the tighter side keeps `fw`; each side's footway then reaches
 *  out to the street's full reach (hw + fw) or to its building, whichever is nearer; a strip under `minFw` is left out.
 *  Pure. */
export function fitFootway(hw: number, fw: number, clearL: number, clearR: number, minHw = Math.min(hw, 2.5), minFw = 0.5): { hw: number; left: number; right: number } {
  if (fw <= 0) return { hw, left: 0, right: 0 };
  const c = Math.min(clearL, clearR), h = Math.max(Math.min(hw, c - fw), Math.min(minHw, hw));
  const side = (clear: number) => { const f = Math.min(clear, hw + fw) - h; return f >= minFw ? f : 0; };
  return { hw: h, left: side(clearL), right: side(clearR) };
}

/** The buildings' edges in local metres on a grid of `cell` metres, for the footways' clearance (fitFootway). */
export class EdgeGrid {
  private cells = new Map<string, number[]>();
  private edges: number[] = [];
  readonly cell: number;
  constructor(rings: [number, number][][], cell = 8) {
    this.cell = cell;
    for (const r of rings) for (let k = 1; k < r.length; k++) {
      const [ax, ay] = r[k - 1], [bx, by] = r[k], id = this.edges.length / 4;
      this.edges.push(ax, ay, bx, by);
      const x0 = Math.floor(Math.min(ax, bx) / cell), x1 = Math.floor(Math.max(ax, bx) / cell), y0 = Math.floor(Math.min(ay, by) / cell), y1 = Math.floor(Math.max(ay, by) / cell);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = `${x}:${y}`; const l = this.cells.get(key); if (l) l.push(id); else this.cells.set(key, [id]); }
    }
  }
  get size() { return this.edges.length / 4; }
  /** Metres along the ray from (x, y) in the unit direction (dx, dy) to the first building edge, Infinity past `max`. */
  ray(x: number, y: number, dx: number, dy: number, max: number): number {
    const c = this.cell, x0 = Math.floor(Math.min(x, x + dx * max) / c), x1 = Math.floor(Math.max(x, x + dx * max) / c), y0 = Math.floor(Math.min(y, y + dy * max) / c), y1 = Math.floor(Math.max(y, y + dy * max) / c);
    let best = Infinity;
    const E = this.edges;
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) for (const id of this.cells.get(`${gx}:${gy}`) ?? []) {
      const ax = E[id * 4], ay = E[id * 4 + 1], ex = E[id * 4 + 2] - ax, ey = E[id * 4 + 3] - ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((ax - x) * ey - (ay - y) * ex) / den, u = ((ax - x) * dy - (ay - y) * dx) / den;
      if (t >= 0 && t <= max && u >= 0 && u <= 1 && t < best) best = t;
    }
    return best;
  }
}

/** Polygons (outer ring, local metres) on a grid of `cell` metres by their boxes: is a point in any of them. */
export class AreaGrid {
  private cells = new Map<string, number[]>();
  private rings: [number, number][][] = [];
  readonly cell: number;
  constructor(rings: [number, number][][], cell = 25) {
    this.cell = cell;
    for (const r of rings) {
      if (r.length < 3) continue;
      const id = this.rings.length; this.rings.push(r);
      const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
      for (let x = Math.floor(Math.min(...xs) / cell); x <= Math.floor(Math.max(...xs) / cell); x++) for (let y = Math.floor(Math.min(...ys) / cell); y <= Math.floor(Math.max(...ys) / cell); y++) {
        const key = `${x}:${y}`; const l = this.cells.get(key); if (l) l.push(id); else this.cells.set(key, [id]);
      }
    }
  }
  get size() { return this.rings.length; }
  has(x: number, y: number): boolean {
    for (const id of this.cells.get(`${Math.floor(x / this.cell)}:${Math.floor(y / this.cell)}`) ?? []) {
      const r = this.rings[id];
      let inside = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
      if (inside) return true;
    }
    return false;
  }
}

/** A line's half widths and footways along its points (fitFootway at each), the half width eased so it changes by at
 *  most `taper` metres per metre along the line (no step at a building's corner). `tagged`: the sidewalks OpenStreetMap
 *  has (fx.kerbs draws them, map/kerbs.ts, from the blocks source): where the middle of this side's footway falls in
 *  one, this footway gives way to it (0 on that side), so the street never has two pavements. */
export function fitAlong(coords: [number, number][], hw: number, fw: number, grid: EdgeGrid | null, taper = 0.1, tagged: AreaGrid | null = null): { hw: number[]; left: number[]; right: number[] } {
  const n = coords.length, H: number[] = [], L: number[] = [], R: number[] = [];
  const reach = hw + fw + 0.5;
  for (let i = 0; i < n; i++) {
    const a = coords[Math.max(0, i - 1)], b = coords[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    const [x, y] = coords[i];
    const cl = grid ? grid.ray(x, y, nx, ny, reach) : Infinity, cr = grid ? grid.ray(x, y, -nx, -ny, reach) : Infinity;
    const f = fitFootway(hw, fw, cl, cr);
    H.push(f.hw); L.push(cl); R.push(cr);
  }
  // ease: the narrowest wins, spread out at the taper both ways
  const d = (i: number) => Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
  for (let i = 1; i < n; i++) H[i] = Math.min(H[i], H[i - 1] + taper * d(i));
  for (let i = n - 2; i >= 0; i--) H[i] = Math.min(H[i], H[i + 1] + taper * d(i + 1));
  // each side's footway from the eased half width
  const side = (clear: number, h: number) => { if (fw <= 0) return 0; const f = Math.min(clear, hw + fw) - h; return f >= 0.5 ? f : 0; };
  const given = (i: number, sg: number) => {
    if (!tagged) return false;
    const a = coords[Math.max(0, i - 1)], b = coords[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, off = sg * (H[i] + fw / 2);
    return tagged.has(coords[i][0] - ((b[1] - a[1]) / len) * off, coords[i][1] + ((b[0] - a[0]) / len) * off);
  };
  return { hw: H, left: L.map((c, i) => (given(i, 1) ? 0 : side(c, H[i]))), right: R.map((c, i) => (given(i, -1) ? 0 : side(c, H[i]))) };
}

/** Splits a polyline so no piece is longer than `step` metres (the ground's height is sampled at every point). */
export function densify(coords: [number, number][], step = 6): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < coords.length; i++) {
    const p = coords[i];
    if (i > 0) {
      const q = coords[i - 1];
      const n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / step);
      for (let k = 1; k < n; k++) out.push([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n]);
    }
    out.push(p);
  }
  return out;
}

/** `zSide`: the ground's height at each point's two outer edges [left (+ across), right], so the street follows a
 *  cross slope (a river bank) instead of standing flat over it (W6b). */
export interface SurfaceLine { coords: [number, number][]; z?: number[]; zSide?: [number, number][]; width: number; footway: number; marks: number; seed: number;
  /** Per point, the carriageway's half width and the footway on the left (+ across) and the right (fitAlong);
   *  per segment, a continuous centre / lane line (centreSolid). Absent: width / 2, footway, dashed. */
  hw?: number[]; walkL?: number[]; walkR?: number[]; solid?: boolean[];
  /** Per segment, no markings (inside a junction or over another carriageway, clipMarkings). */
  off?: boolean[] }
export interface SurfaceBuffers { positions: Float32Array; normals: Float32Array; road: Float32Array; line: Float32Array; dir: Float32Array; count: number }

/** The junction fan's carriageway 'width' for the shader: under the lanes' 0.5 m margin plus a sliver, so no wheel
 *  track and no patch lands on it, and the lanes' modulo never divides by 0. */
export const JUNCTION_W = 1.2;

/** Lift of the whole surface over the ground (m), against the terrain's own triangles between samples. */
export const SURFACE_LIFT = 0.12;

function emptyBuffers() { return { pos: [] as number[], nrm: [] as number[], road: [] as number[], line: [] as number[], dir: [] as number[] }; }
function pack(b: ReturnType<typeof emptyBuffers>): SurfaceBuffers {
  return { positions: new Float32Array(b.pos), normals: new Float32Array(b.nrm), road: new Float32Array(b.road), line: new Float32Array(b.line), dir: new Float32Array(b.dir), count: b.pos.length / 3 };
}

/** Two meshes' buffers: the carriageway (`road`, drawn last, so at a junction one street's asphalt runs over the
 *  other's footway) and the footways with the kerbs' faces (`walk`). Per vertex: `road` = (metres along, metres across
 *  signed (+ left of the line), metres up the kerb), `line` = (carriageway width, footway width, marks, seed), `dir` =
 *  the segment's unit direction. Quads as two triangles; a kerb face stands vertical at the carriageway's edge, facing
 *  the street. */
export function buildStreetSurface(lines: SurfaceLine[], kerb = STREET_SURFACE.kerbHeight, junctions: Junction[] = []): { road: SurfaceBuffers; walk: SurfaceBuffers } {
  const R = emptyBuffers(), W = emptyBuffers();
  // v: four corners [x, y, z, u, across, up] in order a, b (start), c, d (end); triangles a b c, c b d; `ln` per corner
  // (the start's two, then the end's two: the half width may differ at the two ends).
  const quad = (b: ReturnType<typeof emptyBuffers>, v: number[][], n: [number, number, number], ln0: number[], ln1: number[], d: [number, number]) => {
    for (const k of [0, 1, 2, 2, 1, 3]) { const p = v[k]; b.pos.push(p[0], p[1], p[2]); b.nrm.push(...n); b.road.push(p[3], p[4], p[5]); b.line.push(...(k < 2 ? ln0 : ln1)); b.dir.push(...d); }
  };
  for (const line of lines) {
    const c = line.coords, hw0 = line.width / 2, fw0 = line.footway;
    const hwAt = (k: number) => line.hw?.[k] ?? hw0;
    const walkAt = (k: number, side: number) => (side > 0 ? line.walkL?.[k] : line.walkR?.[k]) ?? fw0;
    let along = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x0, y0] = c[i], [x1, y1] = c[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 0.05) continue;
      const tx = (x1 - x0) / len, ty = (y1 - y0) / len, nx = -ty, ny = tx;
      const z0 = (line.z?.[i] ?? 0) + SURFACE_LIFT, z1 = (line.z?.[i + 1] ?? 0) + SURFACE_LIFT;
      const reach = hw0 + fw0;
      // The ground across: from the centre's height to the outer edge's, linearly (flat without zSide).
      const across = (s: number, off: number) => {
        const k = s === 0 ? i : i + 1, zc = (line.z?.[k] ?? 0), side = line.zSide?.[k];
        if (!side || reach <= 0) return 0;
        return ((off >= 0 ? side[0] : side[1]) - zc) * Math.min(1, Math.abs(off) / reach);
      };
      const at = (s: number, off: number, up: number) => {
        const x = s === 0 ? x0 : x1, y = s === 0 ? y0 : y1, z = (s === 0 ? z0 : z1) + across(s, off) + up;
        return [x + nx * off, y + ny * off, z, s === 0 ? along : along + len, off, up];
      };
      const d: [number, number] = [tx, ty];
      const h0 = hwAt(i), h1 = hwAt(i + 1);
      const marks = line.off?.[i] ? 0 : line.marks | (line.solid?.[i] ? MARK.solid : 0);
      const ln = (h: number, f: number) => [2 * h, f, marks, line.seed];
      const fMax0 = Math.max(walkAt(i, 1), walkAt(i, -1)), fMax1 = Math.max(walkAt(i + 1, 1), walkAt(i + 1, -1));
      quad(R, [at(0, -h0, 0), at(0, h0, 0), at(1, -h1, 0), at(1, h1, 0)], [0, 0, 1], ln(h0, fMax0), ln(h1, fMax1), d);
      for (const side of [-1, 1]) {
        const f0 = walkAt(i, side), f1 = walkAt(i + 1, side);
        if (f0 <= 0 && f1 <= 0) continue;
        const e0 = side * h0, e1 = side * h1, o0 = side * (h0 + f0), o1 = side * (h1 + f1);
        const l0 = ln(h0, f0), l1 = ln(h1, f1);
        // The kerb's face, facing the street (normal towards the centre line).
        quad(W, [at(0, e0, 0), at(0, e0, kerb), at(1, e1, 0), at(1, e1, kerb)], [-side * nx, -side * ny, 0], l0, l1, d);
        quad(W, [at(0, e0, kerb), at(0, o0, kerb), at(1, e1, kerb), at(1, o1, kerb)], [0, 0, 1], l0, l1, d);
      }
      along += len;
    }
  }
  // The junctions last, plain asphalt over the arms' ends: a fan from the centre, no markings, no kerb, (u,
  // across) the local metres (so the grain does not stretch); a 1.2 m 'width' keeps the wheel tracks and patches out.
  for (const j of junctions) {
    const zc = j.z + SURFACE_LIFT, ln = [JUNCTION_W, 0, 0, 0.5];
    for (let k = 0; k < j.ring.length; k++) {
      const a = j.ring[k], b = j.ring[(k + 1) % j.ring.length];
      const za = j.zRing[k] + SURFACE_LIFT, zb = j.zRing[(k + 1) % j.ring.length] + SURFACE_LIFT;
      for (const [x, y, z] of [[j.x, j.y, zc], [a[0], a[1], za], [b[0], b[1], zb]]) { R.pos.push(x, y, z); R.nrm.push(0, 0, 1); R.road.push(x, y, 0); R.line.push(...ln); R.dir.push(1, 0); }
    }
  }
  return { road: pack(R), walk: pack(W) };
}

/** The length (m, across the street) of a kerb's shadow on the asphalt: the kerb `h` high, the Sun `sun` (unit,
 *  local east / north / up), `out` the unit direction from the street over that kerb. 0 when the Sun is on the street's
 *  side or below the horizon; capped at 3 m (the shader's twin). */
export function kerbShadow(h: number, sun: [number, number, number], out: [number, number]): number {
  const toward = sun[0] * out[0] + sun[1] * out[1];
  if (sun[2] <= 0 || toward <= 0) return 0;
  return Math.min(3, (h * toward) / Math.max(sun[2], 0.02));
}

/** The markings' width on screen: never under 1.5 px; the coverage scaled so the line keeps its weight. */
export function paintCoverage(metres: number, metresPerPixel: number): { width: number; gain: number } {
  const width = Math.max(metres, 1.5 * metresPerPixel);
  return { width, gain: metres / width };
}

/** The drawn carriageway's height under a point.
 *  The surface stands SURFACE_LIFT over the ground sampled every 6 m and follows the ground across, while the vehicle
 *  stood on the raw terrain's height: 12 cm (a third of the wheel) under the asphalt. The road mesh's triangles are
 *  binned on a grid of `cell` metres once per build; a query reads the triangles of its cell. */
export interface SurfaceIndex { cell: number; bins: Map<string, number[]>; positions: Float32Array }
export function surfaceIndex(positions: Float32Array, cell = 8): SurfaceIndex {
  const bins = new Map<string, number[]>();
  for (let t = 0; t + 9 <= positions.length; t += 9) {
    const xs = [positions[t], positions[t + 3], positions[t + 6]], ys = [positions[t + 1], positions[t + 4], positions[t + 7]];
    const x0 = Math.floor(Math.min(...xs) / cell), x1 = Math.floor(Math.max(...xs) / cell), y0 = Math.floor(Math.min(...ys) / cell), y1 = Math.floor(Math.max(...ys) / cell);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const k = `${i},${j}`; const b = bins.get(k); if (b) b.push(t); else bins.set(k, [t]); }
  }
  return { cell, bins, positions };
}

/** The highest drawn carriageway at local (x, y) (where two streets overlap at a junction, the top one), or null off
 *  the asphalt. Barycentric on each triangle of the cell. */
export function surfaceHeight(index: SurfaceIndex, x: number, y: number): number | null {
  const p = index.positions;
  let best: number | null = null;
  for (const t of index.bins.get(`${Math.floor(x / index.cell)},${Math.floor(y / index.cell)}`) ?? []) {
    const ax = p[t], ay = p[t + 1], bx = p[t + 3], by = p[t + 4], cx = p[t + 6], cy = p[t + 7];
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 1e-9) continue;
    const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det, l3 = 1 - l1 - l2;
    if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
    const z = l1 * p[t + 2] + l2 * p[t + 5] + l3 * p[t + 8];
    if (best === null || z > best) best = z;
  }
  return best;
}

// What Streets GL (StrokeMap junctions), OSM2World (JunctionNodeWorldObject) and CityEngine (crossing shapes) do:
// where three or more arms meet, an intersection polygon of plain asphalt (the convex hull of the arms' ends, each arm
// cut where its carriageway stops overlapping the others'); every marking stops at its edge; where two carriageways
// overlap without a shared node, the markings stop over the overlap. A ramp (two arms at a shallow angle) gets a long
// polygon, so the centre line stops before the split. Bridges by bridge / layer stay out of the surface (as before:
// the basemap draws them), not handled here.

/** A junction: its ring (local metres, convex, counter-clockwise, not closed), the height at its vertices (ground,
 *  without the lift) and at its centre, and whether two of its arms meet at a shallow angle (a ramp's split). */
export interface Junction { x: number; y: number; z: number; ring: [number, number][]; zRing: number[]; ramp: boolean }
/** cap: an arm is never cut further than this from the node (m); pad: the margin past the last overlap (m); rampDeg:
 *  arms closer than this make a ramp; snap: the node key's precision (decimals of a metre). */
export const JUNCTION = { cap: 30, pad: 1, rampDeg: 30, snap: 2 } as const;

const keyXY = (p: [number, number], snap: number) => `${p[0].toFixed(snap)},${p[1].toFixed(snap)}`;

/** Metres along arm i (half width hi) from the node until its carriageway leaves arm j's (half width hj, at angle
 *  theta from arm i, radians, 0..pi). Pure. */
export function armSeparation(hi: number, hj: number, theta: number): number {
  const s = Math.sin(theta), c = Math.cos(theta);
  if (s < 1e-6) return c > 0 ? Infinity : 0;
  const side = (hj + hi * Math.abs(c)) / s;
  return c >= 0 ? side : Math.min(side, (hi * s) / -c);
}

/** The convex hull (Andrew's monotone chain), counter-clockwise, with each kept point's index. */
function hull(pts: [number, number][]): number[] {
  const idx = pts.map((_, i) => i).sort((a, b) => pts[a][0] - pts[b][0] || pts[a][1] - pts[b][1]);
  const cross = (o: number, a: number, b: number) => (pts[a][0] - pts[o][0]) * (pts[b][1] - pts[o][1]) - (pts[a][1] - pts[o][1]) * (pts[b][0] - pts[o][0]);
  const lo: number[] = [], up: number[] = [];
  for (const i of idx) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], i) <= 1e-9) lo.pop(); lo.push(i); }
  for (let k = idx.length - 1; k >= 0; k--) { const i = idx[k]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], i) <= 1e-9) up.pop(); up.push(i); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Point in a ring (ray casting). */
export function inRing(r: [number, number][], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
  return inside;
}

/** The junction polygons of the lines: at every vertex shared by three or more arms (an end counts one, a through
 *  vertex two), each arm cut at the furthest point where its carriageway still overlaps another arm's (armSeparation,
 *  plus `pad`, at most `cap` and the arm's length), the hull of the cuts' two edge points and the node. Pure. */
export function findJunctions(lines: SurfaceLine[], rule: { cap: number; pad: number; rampDeg: number; snap: number } = JUNCTION): Junction[] {
  type Arm = { line: number; at: number; step: number };
  const nodes = new Map<string, Arm[]>();
  lines.forEach((l, li) => {
    const c = l.coords;
    c.forEach((p, k) => {
      const key = keyXY(p, rule.snap);
      const list = nodes.get(key) ?? [];
      if (k > 0) list.push({ line: li, at: k, step: -1 });
      if (k < c.length - 1) list.push({ line: li, at: k, step: 1 });
      nodes.set(key, list);
    });
  });
  const out: Junction[] = [];
  for (const arms of nodes.values()) {
    if (arms.length < 3) continue;
    // Each arm's direction (to its first vertex further than 0.05 m), half width at the node, and path.
    const info = arms.map((a) => {
      const l = lines[a.line], c = l.coords, path: [number, number][] = [c[a.at]], zs: number[] = [l.z?.[a.at] ?? 0], hs: number[] = [l.hw?.[a.at] ?? l.width / 2];
      for (let k = a.at + a.step; k >= 0 && k < c.length; k += a.step) { path.push(c[k]); zs.push(l.z?.[k] ?? 0); hs.push(l.hw?.[k] ?? l.width / 2); }
      let d: [number, number] = [1, 0];
      for (let k = 1; k < path.length; k++) { const dx = path[k][0] - path[0][0], dy = path[k][1] - path[0][1], n = Math.hypot(dx, dy); if (n > 0.05) { d = [dx / n, dy / n]; break; } }
      return { path, zs, hs, d, h: hs[0] };
    });
    let minAng = Math.PI;
    const ring: [number, number][] = [info[0].path[0]];
    const zr: number[] = [info[0].zs[0]];
    info.forEach((a, i) => {
      let r = 0;
      info.forEach((b, j) => {
        if (i === j) return;
        const th = Math.acos(Math.max(-1, Math.min(1, a.d[0] * b.d[0] + a.d[1] * b.d[1])));
        minAng = Math.min(minAng, th);
        r = Math.max(r, armSeparation(a.h, b.h, th));
      });
      r = Math.min(rule.cap, r + rule.pad);
      // Walk r metres along the arm (or to its end).
      let left = r, k = 1, px = a.path[0], z = a.zs[0], h = a.h, dir = a.d;
      for (; k < a.path.length; k++) {
        const q = a.path[k], sl = Math.hypot(q[0] - px[0], q[1] - px[1]);
        if (sl < 1e-9) continue;
        dir = [(q[0] - px[0]) / sl, (q[1] - px[1]) / sl];
        if (sl >= left) { const t = left / sl; px = [px[0] + (q[0] - px[0]) * t, px[1] + (q[1] - px[1]) * t]; z = z + (a.zs[k] - z) * t; h = h + (a.hs[k] - h) * t; left = 0; break; }
        left -= sl; px = q; z = a.zs[k]; h = a.hs[k];
      }
      const nx = -dir[1], ny = dir[0];
      ring.push([px[0] + nx * h, px[1] + ny * h], [px[0] - nx * h, px[1] - ny * h]);
      zr.push(z, z);
    });
    const keep = hull(ring);
    if (keep.length < 3) continue;
    const [x, y] = info[0].path[0];
    out.push({ x, y, z: info[0].zs[0], ring: keep.map((i) => ring[i]), zRing: keep.map((i) => zr[i]), ramp: minAng < (rule.rampDeg * Math.PI) / 180 });
  }
  return out;
}

/** Polygons binned on a grid by their boxes. */
class RingGrid {
  private cells = new Map<string, number[]>();
  readonly cell: number;
  constructor(rings: [number, number][][], cell = 20) {
    this.cell = cell;
    rings.forEach((r, id) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) for (let gy = Math.floor(y0 / cell); gy <= Math.floor(y1 / cell); gy++) {
        const k = `${gx}:${gy}`; const l = this.cells.get(k); if (l) l.push(id); else this.cells.set(k, [id]);
      }
    });
  }
  near(ax: number, ay: number, bx: number, by: number): Set<number> {
    const c = this.cell, s = new Set<number>();
    for (let gx = Math.floor(Math.min(ax, bx) / c); gx <= Math.floor(Math.max(ax, bx) / c); gx++) for (let gy = Math.floor(Math.min(ay, by) / c); gy <= Math.floor(Math.max(ay, by) / c); gy++) for (const id of this.cells.get(`${gx}:${gy}`) ?? []) s.add(id);
    return s;
  }
}

/** The lines with their markings stopped at the junctions' edges and over another carriageway they overlap without a
 *  shared node: each segment split where it crosses such a polygon's edge (the new points interpolated, so the
 *  ground, the widths and the dashes run on unchanged), and `off` (per segment) true on the pieces inside. The other
 *  carriageway is widened by this line's half width, so its edge lines stop too. Pure. */
export function clipMarkings(lines: SurfaceLine[], junctions: Junction[], snap: number = JUNCTION.snap): SurfaceLine[] {
  // Which lines share a vertex (those meet at a node: their overlap is the junction's business, not a crossing's).
  const byNode = new Map<string, Set<number>>();
  lines.forEach((l, li) => l.coords.forEach((p) => { const k = keyXY(p, snap); const s = byNode.get(k) ?? new Set<number>(); s.add(li); byNode.set(k, s); }));
  const linked = lines.map(() => new Set<number>());
  for (const s of byNode.values()) if (s.size > 1) for (const a of s) for (const b of s) linked[a].add(b);
  const rings: [number, number][][] = [], owner: number[] = [];
  for (const j of junctions) { rings.push(j.ring); owner.push(-1); }
  // The other carriageways' quads (made per line below, widened by that line's half width): stored unwidened here.
  const quads: { line: number; a: [number, number]; b: [number, number]; h0: number; h1: number }[] = [];
  lines.forEach((l, li) => {
    for (let i = 0; i < l.coords.length - 1; i++) quads.push({ line: li, a: l.coords[i], b: l.coords[i + 1], h0: l.hw?.[i] ?? l.width / 2, h1: l.hw?.[i + 1] ?? l.width / 2 });
  });
  const maxH = lines.reduce((m, l) => Math.max(m, ...(l.hw ?? [l.width / 2])), 0);
  for (const q of quads) {
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], n = Math.hypot(dx, dy);
    if (n < 0.05) continue;
    const tx = dx / n, ty = dy / n, nx = -ty, ny = tx;
    // Widened by the largest half width (each line tests against its own margin below, `widen`).
    const e = maxH;
    const A: [number, number] = [q.a[0] - tx * e, q.a[1] - ty * e], B: [number, number] = [q.b[0] + tx * e, q.b[1] + ty * e];
    rings.push([[A[0] + nx * (q.h0 + e), A[1] + ny * (q.h0 + e)], [A[0] - nx * (q.h0 + e), A[1] - ny * (q.h0 + e)], [B[0] - nx * (q.h1 + e), B[1] - ny * (q.h1 + e)], [B[0] + nx * (q.h1 + e), B[1] + ny * (q.h1 + e)]]);
    owner.push(q.line);
  }
  // A widened quad tests a point by its distance to the quad's axis segment instead (the widening is this line's own).
  const qOf = new Map<number, (typeof quads)[number]>();
  { let r = junctions.length; for (const q of quads) { if (Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]) < 0.05) continue; qOf.set(r++, q); } }
  const grid = new RingGrid(rings);
  const insideQuad = (q: (typeof quads)[number], x: number, y: number, h: number) => {
    const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], n2 = dx * dx + dy * dy;
    const t = ((x - q.a[0]) * dx + (y - q.a[1]) * dy) / n2;
    if (t < 0 || t > 1) return false;
    const n = Math.sqrt(n2), across = Math.abs(((x - q.a[0]) * -dy + (y - q.a[1]) * dx) / n);
    return across < (q.h0 + (q.h1 - q.h0) * t) + h;
  };
  return lines.map((l, li) => {
    if (!l.marks) return l;
    const c = l.coords, n = c.length;
    const hwAt = (k: number) => l.hw?.[k] ?? l.width / 2;
    const P: [number, number][] = [], Z: number[] = [], ZS: [number, number][] = [], H: number[] = [], WL: number[] = [], WR: number[] = [], S: boolean[] = [], OFF: boolean[] = [];
    const lerp = (a: number | undefined, b: number | undefined, t: number) => (a ?? 0) + ((b ?? 0) - (a ?? 0)) * t;
    const push = (i: number, t: number) => {
      const j = Math.min(n - 1, i + 1);
      P.push([c[i][0] + (c[j][0] - c[i][0]) * t, c[i][1] + (c[j][1] - c[i][1]) * t]);
      if (l.z) Z.push(lerp(l.z[i], l.z[j], t));
      if (l.zSide) ZS.push([lerp(l.zSide[i]?.[0], l.zSide[j]?.[0], t), lerp(l.zSide[i]?.[1], l.zSide[j]?.[1], t)]);
      H.push(hwAt(i) + (hwAt(j) - hwAt(i)) * t);
      if (l.walkL) WL.push(lerp(l.walkL[i], l.walkL[j], t));
      if (l.walkR) WR.push(lerp(l.walkR[i], l.walkR[j], t));
    };
    let any = false;
    for (let i = 0; i < n - 1; i++) {
      const [ax, ay] = c[i], [bx, by] = c[i + 1];
      const ids = [...grid.near(ax, ay, bx, by)].filter((id) => owner[id] !== li && !(owner[id] >= 0 && linked[li].has(owner[id])));
      // Where this segment crosses an edge of a candidate (its own widening for a quad).
      const ts: number[] = [0, 1];
      const h = (hwAt(i) + hwAt(i + 1)) / 2;
      for (const id of ids) {
        const q = qOf.get(id);
        let r = rings[id];
        if (q) {
          const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], m = Math.hypot(dx, dy), tx = dx / m, ty = dy / m, nx = -ty, ny = tx;
          r = [[q.a[0] + nx * (q.h0 + h), q.a[1] + ny * (q.h0 + h)], [q.a[0] - nx * (q.h0 + h), q.a[1] - ny * (q.h0 + h)], [q.b[0] - nx * (q.h1 + h), q.b[1] - ny * (q.h1 + h)], [q.b[0] + nx * (q.h1 + h), q.b[1] + ny * (q.h1 + h)]];
        }
        for (let e = 0; e < r.length; e++) {
          const [cx, cy] = r[e], [dx2, dy2] = r[(e + 1) % r.length];
          const ex = dx2 - cx, ey = dy2 - cy, sx = bx - ax, sy = by - ay, den = sx * ey - sy * ex;
          if (Math.abs(den) < 1e-12) continue;
          const t = ((cx - ax) * ey - (cy - ay) * ex) / den, u = ((cx - ax) * sy - (cy - ay) * sx) / den;
          if (t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1) ts.push(t);
        }
      }
      ts.sort((a, b) => a - b);
      for (let k = 0; k < ts.length - 1; k++) {
        if (ts[k + 1] - ts[k] < 1e-6) continue;
        push(i, ts[k]);
        const tm = (ts[k] + ts[k + 1]) / 2, mx = ax + (bx - ax) * tm, my = ay + (by - ay) * tm;
        const off = ids.some((id) => { const q = qOf.get(id); return q ? insideQuad(q, mx, my, h) : inRing(rings[id], mx, my); });
        if (off) any = true;
        OFF.push(off); S.push(l.solid?.[i] ?? false);
      }
    }
    push(n - 1, 0);
    if (!any) return l;
    return { ...l, coords: P, z: l.z ? Z : undefined, zSide: l.zSide ? ZS : undefined, hw: H, walkL: l.walkL ? WL : undefined, walkR: l.walkR ? WR : undefined, solid: l.solid ? S : undefined, off: OFF };
  });
}

// The Grigorescu roundabout is mapped in OSM as six short two-way ways round a ~9 m circle, each drawn as its own
// carriageway with its own kerbs and centre line, so they crossed in jagged patches. As SUMO netconvert, CityEngine
// and Streets GL build a node: one carriageway for the ring (a closed line round the island, its kerb and the island
// from the ring's own outline), the mapped ring ways out, the arms cut where they enter the ring (their markings and
// footways stop short of it).

/** A roundabout: its centre (local m), the ring's centre-line radius and half width (m). */
export interface Roundabout { x: number; y: number; r: number; hw: number }

/** The lines with the roundabout built as one ring. Pure. `zAt` gives the ground under a local point. */
export function withRoundabout(lines: SurfaceLine[], rb: Roundabout, zAt: (x: number, y: number) => number, seg = 48): SurfaceLine[] {
  const outer = rb.r + rb.hw, d = (p: [number, number]) => Math.hypot(p[0] - rb.x, p[1] - rb.y);
  const out: SurfaceLine[] = [];
  for (const l of lines) {
    const c = l.coords;
    if (!c.some((p) => d(p) < outer + 6)) { out.push(l); continue; }
    // Keep the runs of segments not wholly inside the ring (both ends within it, less a 0.3 m overlap).
    const keepSeg = c.slice(0, -1).map((p, i) => !(d(p) < outer - 0.3 && d(c[i + 1]) < outer - 0.3));
    let i = 0;
    while (i < keepSeg.length) {
      if (!keepSeg[i]) { i++; continue; }
      let j = i;
      while (j < keepSeg.length && keepSeg[j]) j++;
      // points i..j, segments i..j-1
      const pick = <T>(a: T[] | undefined) => a?.slice(i, j + 1);
      const segs = <T>(a: T[] | undefined) => a?.slice(i, j);
      const coords = c.slice(i, j + 1);
      const near = coords.map((p) => d(p) < outer + 3);
      const piece: SurfaceLine = { ...l, coords, z: pick(l.z), zSide: pick(l.zSide), hw: pick(l.hw), solid: segs(l.solid),
        walkL: (pick(l.walkL) ?? coords.map(() => l.footway)).map((w, k) => (near[k] ? 0 : w)),
        walkR: (pick(l.walkR) ?? coords.map(() => l.footway)).map((w, k) => (near[k] ? 0 : w)),
        off: coords.slice(0, -1).map((p, k) => (segs(l.off)?.[k] ?? false) || d(p) < outer + 2 || d(coords[k + 1]) < outer + 2) };
      if (coords.length > 1) out.push(piece);
      i = j;
    }
  }
  // The ring: counter-clockwise, so its left (+ across) is the island; the island's footway fills it up to the kerb.
  const coords: [number, number][] = [];
  for (let k = 0; k <= seg; k++) { const a = (2 * Math.PI * k) / seg; coords.push([rb.x + Math.cos(a) * rb.r, rb.y + Math.sin(a) * rb.r]); }
  const z = coords.map(([x, y]) => zAt(x, y) + 0.015);
  const island = Math.max(0, rb.r - rb.hw - 0.05);
  out.push({ coords, z, width: 2 * rb.hw, footway: 0, marks: 0, seed: 0.37, hw: coords.map(() => rb.hw), walkL: coords.map(() => island), walkR: coords.map(() => 0) });
  return out;
}
