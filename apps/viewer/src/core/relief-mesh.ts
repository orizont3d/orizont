//                map's cut, as the lines have it), a row every degree of latitude, finer near the poles (the lines'
//                own ladder, where Van der Grinten and Mercator bend most), one row on Web Mercator's last parallel
//                (the map stops there), and the equator twice
//   the cuts     no triangle crosses a cut: the 180 meridian is the net's two ends; Cassini's cut, the far half of the
//                equator, is the seam between the two copies of the equator's row (each copy is projected a
//                hair to its own side of it, so it lands on its side of the cut)
//   the globe    a vertex the eye does not see is held on the limb, as the lines' points are, and marked far: a
//                triangle with all three far is the far side (drawn by the flat map's share, nothing on the finished
//                globe), one with a far corner ends on the limb
// Between two vertices the mesh is straight where the map is curved: under 1 px at 1080 on the land's own vertices
// (relief-mesh.test.ts). Pure: no clock, no state but the made-once net.
import { MERCATOR_MAX_LAT, globePoint, isGlobe, project, type Centre, type Projection } from '@orizont3d/core/projection-morph';

/** The extra rows near each pole (the lines' ladder, core/projection-morph.ts, without its whole degrees). */
const POLE_ROWS: readonly number[] = [82.5, MERCATOR_MAX_LAT, 85.5, 88.8, 89.4, 89.7, 89.9, 89.97, 89.99, 89.999];
/** How far off the equator its two copies are projected, the southern one south, the northern one north, degrees (a
 *  tenth of a millimeter on the ground): each lands on its own side of Cassini's cut, and the two points where that
 *  cut ends (90 E and 90 W on the equator, a whole edge of Cassini's map) on the middle of their half of the edge. */
const OFF_EQUATOR = 1e-9;

export interface ReliefMesh {
  cols: number; rows: number;
  /** Each row's latitude, south to north; the equator is there twice (`equator`: the southern copy's row). */
  lats: Float64Array; equator: number;
  /** Per vertex (row by row, west to east): the texture's u, v (v = 0 at the north pole). */
  uv: Float32Array;
  /** Two triangles per cell, none between the equator's two copies. */
  index: Uint32Array;
}

let MESH: ReliefMesh | null = null;
export function reliefMesh(): ReliefMesh {
  if (MESH) return MESH;
  const south: number[] = [];
  for (let lat = -90; lat < 0; lat++) south.push(lat);
  for (const l of POLE_ROWS) south.push(-l);
  south.sort((x, y) => x - y);
  const north = south.map((l) => -l).reverse();
  const lats = Float64Array.from([...south, 0, 0, ...north]), equator = south.length;
  const cols = 361, rows = lats.length;
  const uv = new Float32Array(cols * rows * 2);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { uv[2 * (r * cols + c)] = c / 360; uv[2 * (r * cols + c) + 1] = (90 - lats[r]) / 180; }
  const index = new Uint32Array((cols - 1) * (rows - 2) * 6);
  let n = 0;
  for (let r = 0; r < rows - 1; r++) {
    if (r === equator) continue;
    for (let c = 0; c < cols - 1; c++) {
      const v00 = r * cols + c, v10 = v00 + 1, v01 = v00 + cols, v11 = v01 + 1;
      index[n++] = v00; index[n++] = v10; index[n++] = v11; index[n++] = v00; index[n++] = v11; index[n++] = v01;
    }
  }
  return (MESH = { cols, rows, lats, equator, uv, index });
}

/** The mesh in one projection: x, y in the map's own units (y up) and 1 where the vertex is on a globe's far side,
 *  three numbers per vertex. Exactly the morph's `project` (a flat map) or `globePoint` (a globe, `centre` its view). */
export function reliefPositions(p: Projection, centre: Centre = [0, 0]): Float32Array {
  const m = reliefMesh(), out = new Float32Array(m.cols * m.rows * 3), globe = isGlobe(p);
  for (let r = 0; r < m.rows; r++) {
    const lat = r === m.equator ? -OFF_EQUATOR : r === m.equator + 1 ? OFF_EQUATOR : m.lats[r];
    for (let c = 0; c < m.cols; c++) {
      const i = 3 * (r * m.cols + c), lng = c - 180;
      if (globe) { const o = globePoint(p, lng, lat, centre); out[i] = o.x; out[i + 1] = o.y; out[i + 2] = o.near ? 0 : 1; }
      else { const q = project(p, lng, lat); out[i] = q[0]; out[i + 1] = q[1]; }
    }
  }
  return out;
}

/** A map on the frame (ui/clip-overlay/projection-morph-draw.ts Screen). */
export type ReliefScreen = { cx: number; cy: number; s: number };
/** A point of map `a` and the same point of map `b` on the frame at `k`: each on its own map's place, blended as the
 *  morph blends its lines. The vertex shader (ui/clip-overlay/relief-gl.ts) is this line. */
export const blendOnFrame = (ax: number, ay: number, bx: number, by: number, sa: ReliefScreen, sb: ReliefScreen, k: number): [number, number] =>
  [(sa.cx + ax * sa.s) * (1 - k) + (sb.cx + bx * sb.s) * k, (sa.cy - ay * sa.s) * (1 - k) + (sb.cy - by * sb.s) * k];

/** Where the mesh puts a place: its cell's triangle, the three corners' positions weighted as the rasterizer does.
 *  `far`: the largest of the three corners' marks (1 = a corner on the far side). Null outside the world. */
export function reliefAt(pos: Float32Array, lng: number, lat: number): { x: number; y: number; far: number } | null {
  const m = reliefMesh();
  if (!(lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90)) return null;
  const c = Math.min(m.cols - 2, Math.floor(lng + 180)), u = lng + 180 - c;
  // the row under the place: in the southern half up to the equator's southern copy, else from its northern one
  let lo = lat < 0 ? 0 : m.equator + 1, hi = lat < 0 ? m.equator : m.rows - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (m.lats[mid] <= lat) lo = mid; else hi = mid; }
  const r = lo, v = (lat - m.lats[r]) / (m.lats[r + 1] - m.lats[r]);
  const v00 = r * m.cols + c, v10 = v00 + 1, v01 = v00 + m.cols, v11 = v01 + 1;
  // the cell's two triangles (v00 v10 v11 under the diagonal, v00 v11 v01 over it), as the index has them
  const [i, j, l, wi, wj, wl] = u >= v ? [v00, v10, v11, 1 - u, u - v, v] : [v00, v11, v01, 1 - v, u, v - u];
  return { x: pos[3 * i] * wi + pos[3 * j] * wj + pos[3 * l] * wl, y: pos[3 * i + 1] * wi + pos[3 * j + 1] * wj + pos[3 * l + 1] * wl, far: Math.max(pos[3 * i + 2], pos[3 * j + 2], pos[3 * l + 2]) };
}
