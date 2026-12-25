// The scenario's edges as ribbons of light. Each simulated edge (one direction of a street, from edge-flow.json: its
// centre line in the driving direction, its lanes, and per minute its flow, density and speed) is a strip on the
// driving side of its line; how bright, how wide on the screen and how full of lights it is at a moment comes from the
// edge's own series through `trafficFlowAt` (three/traffic-edges.ts), never from the hourly model. The streets the
// scenario does not simulate are the hourly model's (three/roads.ts), named as such, and `cutSimulated` takes the
// simulated stretches out of those so that no street is lit twice. A SCENARIO, NOT A MEASUREMENT. Pure geometry and
// numbers, no clock of their own; tested.
import { type RoadLine } from './roads';
import { type EdgeFlowFile, type EdgeSeries, indexEdges, trafficFlowAt, SLOT_MIN } from './traffic-edges';

/** A lane of a simulated edge, metres (the ribbon's width is its lanes; the lights' lanes in the shader are the same). */
export const EDGE_LANE_METRES = 3;
/** The lights' cell along a lane, metres: fixed (the jam spacing of the ribbons, SLOT_MIN), so the pattern of lights
 *  does not reshuffle when the density changes; a cell is lit with the probability `fill`. */
export const EDGE_CELL_METRES = SLOT_MIN;
/** Brightness by flow: (flow / fullFlow) ^ GAIN_GAMMA, at most 1. Monotone: brighter where more cars pass. */
export const GAIN_GAMMA = 0.5;
/** The flow is the mean of this many minutes round the moment (a minute's count is 60 vehicles per hour per car). */
export const FLOW_MEAN_MINUTES = 5;

export interface EdgeLine { coords: [number, number][]; lanes: number; z?: number[] }
export interface EdgeRibbonBuffers {
  /** Per vertex: the centre line's point (x, y, z), the unit normal towards the driving side, 0 on the line / 1 at the
   *  kerb, metres along the edge, the edge's lanes, its seed, and its index in the file. Two triangles per segment. */
  positions: Float32Array; normals: Float32Array; across: Float32Array; along: Float32Array; lanes: Float32Array; seeds: Float32Array;
  edge: Uint32Array; index: Uint32Array; vertices: number; triangles: number;
}

const seedOf = (i: number) => { const x = Math.sin((i + 1) * 127.1) * 43758.5453; return x - Math.floor(x); };

/** The ribbons of the edges (local metres). `lines[i]` is edge i of the file; an edge with no length gives nothing. */
export function buildEdgeRibbons(lines: EdgeLine[]): EdgeRibbonBuffers {
  const pos: number[] = [], nor: number[] = [], acr: number[] = [], alo: number[] = [], lan: number[] = [], see: number[] = [], edg: number[] = [], idx: number[] = [];
  lines.forEach((line, e) => {
    const c = line.coords;
    let along = 0;
    for (let i = 0; i < c.length - 1; i++) {
      const [x0, y0] = c[i], [x1, y1] = c[i + 1];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
      if (len < 0.5) continue;
      // The driving side is the right of the direction (x east, y north): (dy, -dx).
      const nx = dy / len, ny = -dx / len;
      const z0 = (line.z?.[i] ?? 0) + 0.4, z1 = (line.z?.[i + 1] ?? 0) + 0.4;
      const v = pos.length / 3;
      for (const [x, y, z, u, a] of [[x0, y0, z0, along, 0], [x0, y0, z0, along, 1], [x1, y1, z1, along + len, 0], [x1, y1, z1, along + len, 1]]) {
        pos.push(x, y, z); nor.push(nx, ny); acr.push(a); alo.push(u); lan.push(line.lanes); see.push(seedOf(e)); edg.push(e);
      }
      idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      along += len;
    }
  });
  return { positions: new Float32Array(pos), normals: new Float32Array(nor), across: new Float32Array(acr), along: new Float32Array(alo), lanes: new Float32Array(lan), seeds: new Float32Array(see), edge: new Uint32Array(edg), index: new Uint32Array(idx), vertices: pos.length / 3, triangles: idx.length / 3 };
}

// ---- the look of every edge at a moment ----

/** Floats per edge in the look: gain (0..1, by flow), fill (0..1, the share of the lights' cells that are lit, by
 *  density), phase (metres the lights have moved along the edge since the window's start, at the minutes' mean speeds),
 *  load (the travel time index, free speed / mean speed, 1 = free; 0 = nothing drove in the minutes round it). */
export const LOOK_STRIDE = 4;

export interface EdgeLooks {
  t0: number; step: number; n: number; edges: number; fullFlow: number;
  /** Per edge and minute (edge * n + minute): the gain and the fill at the minute's middle, the speed in m/s. */
  gain: Float32Array; fill: Float32Array; speed: Float32Array; load: Float32Array;
  /** Per edge and minute start (edge * (n + 1) + minute): metres moved since t0. */
  dist: Float32Array;
}

/** The series of the file turned into what the ribbons draw, once: per edge and minute, through `trafficFlowAt`. */
export function prepareEdgeLooks(file: EdgeFlowFile, fullFlow: number, gamma: number = GAIN_GAMMA): EdgeLooks {
  const { t0, step, n } = file, E = file.edges.length;
  const index = indexEdges(file);
  const load = new Float32Array(E * n), gain = new Float32Array(E * n), fill = new Float32Array(E * n), speed = new Float32Array(E * n), dist = new Float32Array(E * (n + 1));
  const half = Math.floor(FLOW_MEAN_MINUTES / 2);
  file.edges.forEach((e: EdgeSeries, i) => {
    for (let k = 0; k < n; k++) {
      // The flow: the mean of the minutes round this one that exist (fewer at the window's ends).
      let sum = 0, cnt = 0;
      for (let j = Math.max(0, k - half); j <= Math.min(n - 1, k + half); j++) { sum += e.flow[j] ?? 0; cnt++; }
      const flow = cnt ? sum / cnt : 0;
      // The load: the travel time index over the same minutes, weighted by the flow (the minutes nobody drove left out).
      let tw = 0, tn = 0;
      for (let j = Math.max(0, k - half); j <= Math.min(n - 1, k + half); j++) {
        const v = e.speed[j] ?? 0, q = Math.max(e.flow[j] ?? 0, 1e-3);
        if (v > 0 && e.free_kmh > 0) { tw += q * (e.free_kmh / v); tn += q; }
      }
      load[i * n + k] = tn > 0 ? Math.max(1, tw / tn) : 0;
      gain[i * n + k] = fullFlow > 0 ? Math.min(1, Math.max(0, flow / fullFlow)) ** gamma : 0;
      // The density and the pace as the ribbons read them (trafficFlowAt), the density put on the fixed cell:
      // share / slot is vehicles per metre of lane, so the fixed cell is lit with share x cell / slot.
      const look = trafficFlowAt(file, index, e.id, t0 + (k + 0.5) * step);
      fill[i * n + k] = look ? Math.min(1, (look.share * EDGE_CELL_METRES) / look.slot) : 0;
      const v = ((look ? look.pace : 1) * e.free_kmh) / 3.6;
      speed[i * n + k] = v;
      dist[i * (n + 1) + k + 1] = dist[i * (n + 1) + k] + v * step;
    }
  });
  return { t0, step, n, edges: E, fullFlow, gain, fill, speed, dist, load };
}

/** Every edge's look at `tau` (seconds since midnight) into `out` (LOOK_STRIDE per edge): gain and fill between the
 *  middles of the two minutes round tau (the first and the last minute hold at the ends), the phase exact. Returns
 *  false, and writes nothing, outside the simulated window: the caller then draws the hourly model, not this. */
export function edgeLooksAt(L: EdgeLooks, tau: number, out: Float32Array, mask?: Float32Array): boolean {
  const end = L.t0 + L.n * L.step;
  if (!(tau >= L.t0 && tau <= end) || L.n < 1) return false;
  const k = Math.min(L.n - 1, Math.floor((tau - L.t0) / L.step));
  // Between minute middles: a = the minute whose middle is at or before tau, b = the next.
  const m = (tau - L.t0) / L.step - 0.5;
  const a = Math.min(L.n - 1, Math.max(0, Math.floor(m))), b = Math.min(L.n - 1, a + 1), f = Math.min(1, Math.max(0, m - a));
  const into = tau - (L.t0 + k * L.step);
  for (let e = 0; e < L.edges; e++) {
    const r = e * L.n, o = e * LOOK_STRIDE;
    out[o] = L.gain[r + a] + (L.gain[r + b] - L.gain[r + a]) * f;
    out[o + 1] = L.fill[r + a] + (L.fill[r + b] - L.fill[r + a]) * f;
    out[o + 2] = L.dist[e * (L.n + 1) + k] + L.speed[r + k] * into;
    // The load holds its minute (a step, not a blend: a colour class does not pass through the ones between).
    out[o + 3] = L.load[r + k];
    // One node's bundle: its edges at their share, the rest of the network dimmed (opaque, a darker light).
    if (mask) { out[o] *= mask[e]; out[o + 1] *= mask[e]; }
  }
  return true;
}

/** The edges' looks spread to the ribbons' vertices (`edge` = each vertex's edge), for the dynamic attribute. */
export function spreadLooks(looks: Float32Array, edge: Uint32Array, out: Float32Array): void {
  for (let v = 0; v < edge.length; v++) {
    const o = edge[v] * LOOK_STRIDE, w = v * LOOK_STRIDE;
    out[w] = looks[o]; out[w + 1] = looks[o + 1]; out[w + 2] = looks[o + 2]; out[w + 3] = looks[o + 3];
  }
}

// ---- the streets beside the scenario ----

/** The hourly model's road lines with the simulated stretches cut out: a segment of a line goes when a simulated edge
 *  runs within `tol` metres of its middle, parallel to it within `deg` degrees (either direction: a road line carries
 *  both, an edge one). What is left keeps its width, seed and heights. Local metres on both sides. */
export function cutSimulated(lines: RoadLine[], edges: [number, number][][], tol = 12, deg = 25): RoadLine[] {
  const CELL = 60, minCos = Math.cos((deg * Math.PI) / 180);
  const grid = new Map<string, number[]>();
  const segs: number[] = [];
  const key = (cx: number, cy: number) => `${cx},${cy}`;
  for (const c of edges) {
    for (let i = 0; i < c.length - 1; i++) {
      const [x0, y0] = c[i], [x1, y1] = c[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      if (len < 0.5) continue;
      const s = segs.length / 4;
      segs.push(x0, y0, x1, y1);
      // Every cell the segment's box touches (grown by the tolerance).
      const ax = Math.floor((Math.min(x0, x1) - tol) / CELL), bx = Math.floor((Math.max(x0, x1) + tol) / CELL);
      const ay = Math.floor((Math.min(y0, y1) - tol) / CELL), by = Math.floor((Math.max(y0, y1) + tol) / CELL);
      for (let cx = ax; cx <= bx; cx++) for (let cy = ay; cy <= by; cy++) { const k = key(cx, cy); const a = grid.get(k); if (a) a.push(s); else grid.set(k, [s]); }
    }
  }
  const simulated = (x0: number, y0: number, x1: number, y1: number): boolean => {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0);
    const cand = grid.get(key(Math.floor(mx / CELL), Math.floor(my / CELL)));
    if (!cand || len < 1e-6) return false;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    for (const s of cand) {
      const ex0 = segs[s * 4], ey0 = segs[s * 4 + 1], ex = segs[s * 4 + 2] - ex0, ey = segs[s * 4 + 3] - ey0, el = Math.hypot(ex, ey);
      if (Math.abs((ux * ex + uy * ey) / el) < minCos) continue;
      const t = Math.min(1, Math.max(0, ((mx - ex0) * ex + (my - ey0) * ey) / (el * el)));
      if (Math.hypot(mx - (ex0 + ex * t), my - (ey0 + ey * t)) <= tol) return true;
    }
    return false;
  };
  const out: RoadLine[] = [];
  for (const line of lines) {
    const c = line.coords;
    let from = 0;
    const flush = (to: number) => { if (to > from) out.push({ ...line, coords: c.slice(from, to + 1), z: line.z?.slice(from, to + 1) }); };
    for (let i = 0; i < c.length - 1; i++) {
      if (simulated(c[i][0], c[i][1], c[i + 1][0], c[i + 1][1])) { flush(i); from = i + 1; }
    }
    flush(c.length - 1);
  }
  return out;
}

// One node's bundle ----

const masks = new WeakMap<object, Map<string, Float32Array>>();
/** Per edge of the series: 1 for the edge most of the node's vehicles drive, down to ~0.3 for the fewest (the square
 *  root of the share, as the gain), and `rest` for the edges none of them drive. Cached per file and node. */
export function nodeMask(file: EdgeFlowFile, node: { id: string; edges: Record<string, number> } | undefined, rest: number): Float32Array | undefined {
  if (!node) return undefined;
  let byFile = masks.get(file);
  if (!byFile) { byFile = new Map(); masks.set(file, byFile); }
  const key = `${node.id}:${rest}`;
  const had = byFile.get(key);
  if (had) return had;
  const most = Math.max(1, ...Object.values(node.edges));
  const m = new Float32Array(file.edges.length);
  file.edges.forEach((e, i) => { const c = node.edges[e.id]; m[i] = c ? Math.max(0.3, Math.sqrt(c / most)) : rest; });
  byFile.set(key, m);
  return m;
}
