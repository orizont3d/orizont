// Each cycle is one vehicle of the SUMO scenario on its own track (three/traffic-tracks.ts), with the way it drove in
// the last `seconds` simulated seconds behind it as a trail: the trail's length is the vehicle's speed, so where the
// street jams the trails shorten and bunch up. The color is the load of the street the vehicle is on (the edge under
// it, three/traffic-ribbons.ts `load`), never the vehicle's own. Everything is a function of `tau` alone: no state is
// carried from one frame to the next, so Play and the export draw the same frame for the same second. A SCENARIO, NOT
// A MEASUREMENT. Pure; tested.
import { type EdgeFlowFile } from './traffic-edges';
import { type Track, type TrackSet } from './traffic-tracks';

/** A trail is this many stretches (one more points), the head first. */
export const CYCLE_SEGMENTS = 8;
export const CYCLE_POINTS = CYCLE_SEGMENTS + 1;
/** Vertices per cycle: two per point of the trail (the two sides of its ribbon). */
export const CYCLE_VERTS = CYCLE_POINTS * 2;
/** A standing vehicle is still a mark this long (m): a car's own length. */
export const CYCLE_MIN_METRES = 4.4;

const KY = 111_320;

/** A track's point at `tau`, held at its ends (a trail reaches back before the vehicle entered: it stays at its start). */
function pointAt(tr: Track, tau: number, out: Float32Array, o: number): void {
  const { t, x, y } = tr, m = t.length;
  if (tau <= t[0]) { out[o] = x[0]; out[o + 1] = y[0]; return; }
  if (tau >= t[m - 1]) { out[o] = x[m - 1]; out[o + 1] = y[m - 1]; return; }
  let lo = 0, hi = m - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (t[mid] <= tau) lo = mid; else hi = mid - 1; }
  const k = Math.min(lo, m - 2), f = (tau - t[k]) / Math.max(t[k + 1] - t[k], 1e-9);
  out[o] = x[k] + f * (x[k + 1] - x[k]); out[o + 1] = y[k] + f * (y[k + 1] - y[k]);
}

/**
 * The trail of one vehicle at `tau`: CYCLE_POINTS points (x, y in the track set's metres) into `out` from `o`, the
 * head first, each `seconds / CYCLE_SEGMENTS` simulated seconds before the one ahead of it. Returns the trail's length
 * in metres (what the eye reads as the speed: metres driven in `seconds`). A vehicle that drove less than `least`
 * metres gets a straight mark `least` long behind it along `heading` (radians, east = 0), so a queue is a row of short
 * marks, not a row of nothing.
 */
export function cycleTrail(tr: Track, tau: number, seconds: number, heading: number, out: Float32Array, o = 0, least = CYCLE_MIN_METRES): number {
  const dt = Math.max(0, seconds) / CYCLE_SEGMENTS;
  let len = 0;
  for (let i = 0; i < CYCLE_POINTS; i++) {
    pointAt(tr, tau - i * dt, out, o + i * 2);
    if (i) len += Math.hypot(out[o + i * 2] - out[o + i * 2 - 2], out[o + i * 2 + 1] - out[o + i * 2 - 1]);
  }
  if (len >= least) return len;
  const hx = out[o], hy = out[o + 1], cx = Math.cos(heading), cy = Math.sin(heading);
  for (let i = 1; i < CYCLE_POINTS; i++) { const d = (least * i) / CYCLE_SEGMENTS; out[o + i * 2] = hx - cx * d; out[o + i * 2 + 1] = hy - cy * d; }
  return least;
}

/**
 * A trail's ribbon: for each of its points (x, y, z in the layer's metres, head first, CYCLE_POINTS of them from `p`)
 * two vertices at the point itself, with the unit normal of the trail there (the mean of the two stretches round it);
 * the shader widens them. Writes 3 floats of position and 2 of normal per vertex from vertex `v`.
 */
export function cycleRibbon(pts: Float32Array, p: number, pos: Float32Array, nor: Float32Array, v: number): void {
  let lx = 1, ly = 0;
  for (let i = 0; i < CYCLE_POINTS; i++) {
    const a = p + Math.max(0, i - 1) * 3, b = p + Math.min(CYCLE_POINTS - 1, i + 1) * 3;
    // The trail runs from the tail to the head: the direction at a point is from the next point back to the one ahead.
    let dx = pts[a] - pts[b], dy = pts[a + 1] - pts[b + 1];
    const len = Math.hypot(dx, dy);
    if (len > 1e-4) { dx /= len; dy /= len; lx = dx; ly = dy; } else { dx = lx; dy = ly; }
    const q = p + i * 3;
    for (let s = 0; s < 2; s++) {
      const w = (v + i * 2 + s) * 3, n = (v + i * 2 + s) * 2;
      pos[w] = pts[q]; pos[w + 1] = pts[q + 1]; pos[w + 2] = pts[q + 2];
      nor[n] = -dy; nor[n + 1] = dx;
    }
  }
}

/** The attributes that never change, for `max` cycles: -1 / +1 across, 0 (head) .. 1 (tail's end) along, the triangles. */
export function cycleStatics(max: number): { across: Float32Array; along: Float32Array; index: Uint32Array } {
  const across = new Float32Array(max * CYCLE_VERTS), along = new Float32Array(max * CYCLE_VERTS), index = new Uint32Array(max * CYCLE_SEGMENTS * 6);
  for (let c = 0; c < max; c++) {
    for (let i = 0; i < CYCLE_POINTS; i++) for (let s = 0; s < 2; s++) { const v = c * CYCLE_VERTS + i * 2 + s; across[v] = s ? 1 : -1; along[v] = i / CYCLE_SEGMENTS; }
    for (let i = 0; i < CYCLE_SEGMENTS; i++) { const v = c * CYCLE_VERTS + i * 2, o = (c * CYCLE_SEGMENTS + i) * 6; index[o] = v; index[o + 1] = v + 1; index[o + 2] = v + 2; index[o + 3] = v + 2; index[o + 4] = v + 1; index[o + 5] = v + 3; }
  }
  return { across, along, index };
}

// ---- the street a vehicle is on ----

export interface EdgeGrid { cell: number; cells: Map<number, number[]>; /** Per segment: edge, x0, y0, x1, y1. */ segs: Float32Array }

const cellKey = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);

/** The edges' segments on a grid, in the track set's own metres (as pipeline/sources/traffic_nodes.py snaps them). */
export function edgeGrid(file: EdgeFlowFile, set: Pick<TrackSet, 'lon0' | 'lat0'>, cell = 40): EdgeGrid {
  const kx = KY * Math.cos((set.lat0 * Math.PI) / 180), segs: number[] = [], cells = new Map<number, number[]>();
  file.edges.forEach((e, ei) => {
    for (let i = 0; i < e.coords.length - 1; i++) {
      const x0 = (e.coords[i][0] - set.lon0) * kx, y0 = (e.coords[i][1] - set.lat0) * KY, x1 = (e.coords[i + 1][0] - set.lon0) * kx, y1 = (e.coords[i + 1][1] - set.lat0) * KY;
      if (Math.hypot(x1 - x0, y1 - y0) < 1e-3) continue;
      const s = segs.length / 5;
      segs.push(ei, x0, y0, x1, y1);
      for (let cx = Math.floor(Math.min(x0, x1) / cell) - 1; cx <= Math.floor(Math.max(x0, x1) / cell) + 1; cx++)
        for (let cy = Math.floor(Math.min(y0, y1) / cell) - 1; cy <= Math.floor(Math.max(y0, y1) / cell) + 1; cy++) { const k = cellKey(cx, cy), a = cells.get(k); if (a) a.push(s); else cells.set(k, [s]); }
    }
  });
  return { cell, cells, segs: Float32Array.from(segs) };
}

/** The edge driven at (x, y) heading (hx, hy): the nearest segment within `tol` metres that runs the vehicle's way
 *  (a street's other direction is another edge, with another load); -1 when none (inside a junction, off the net). */
export function edgeUnder(g: EdgeGrid, x: number, y: number, hx: number, hy: number, tol = 12): number {
  const cand = g.cells.get(cellKey(Math.floor(x / g.cell), Math.floor(y / g.cell)));
  if (!cand) return -1;
  let best = -1, bd = tol;
  for (const s of cand) {
    const o = s * 5, ax = g.segs[o + 1], ay = g.segs[o + 2], sx = g.segs[o + 3] - ax, sy = g.segs[o + 4] - ay;
    if (hx * sx + hy * sy <= 0) continue;
    const t = Math.min(1, Math.max(0, ((x - ax) * sx + (y - ay) * sy) / (sx * sx + sy * sy)));
    const d = Math.hypot(x - (ax + t * sx), y - (ay + t * sy));
    if (d < bd) { bd = d; best = g.segs[o]; }
  }
  return best;
}

/** The edge under a trail (its points from `o`, head first): the head's, or, while the head crosses a junction, the
 *  one under the first point behind it that is on a street. The direction at a point is towards the point ahead. */
export function edgeOfTrail(g: EdgeGrid, pts: Float32Array, o: number, heading: number): number {
  let hx = Math.cos(heading), hy = Math.sin(heading);
  for (let i = 0; i < CYCLE_POINTS; i++) {
    const x = pts[o + i * 2], y = pts[o + i * 2 + 1];
    if (i) { const dx = pts[o + i * 2 - 2] - x, dy = pts[o + i * 2 - 1] - y; if (dx * dx + dy * dy > 0.01) { hx = dx; hy = dy; } }
    const e = edgeUnder(g, x, y, hx, hy);
    if (e >= 0) return e;
  }
  return -1;
}

// ---- one node's vehicles ----

const passing = new WeakMap<object, Map<string, Uint8Array>>();
/** Per track: 1 when the vehicle passes the node, that is, a point of its track lies within `radius` metres of `at`
 *  ([lng, lat]): the rule of pipeline/sources/traffic_nodes.py (its `vehicles` is the count of these). Cached. */
export function nodeVehicles(set: TrackSet, node: { id: string; at: [number, number] | number[] }, radius: number): Uint8Array {
  let bySet = passing.get(set);
  if (!bySet) { bySet = new Map(); passing.set(set, bySet); }
  const key = `${node.id}:${node.at[0]},${node.at[1]}:${radius}`;
  const had = bySet.get(key);
  if (had) return had;
  const X = (node.at[0] - set.lon0) * KY * Math.cos((set.lat0 * Math.PI) / 180), Y = (node.at[1] - set.lat0) * KY, r2 = radius * radius;
  const out = new Uint8Array(set.tracks.length);
  set.tracks.forEach((tr, i) => {
    for (let k = 0; k < tr.t.length; k++) if ((tr.x[k] - X) ** 2 + (tr.y[k] - Y) ** 2 < r2) { out[i] = 1; break; }
  });
  bySet.set(key, out);
  return out;
}
