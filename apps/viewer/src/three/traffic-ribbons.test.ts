import { describe, expect, it } from 'vitest';
import { type RoadLine } from './roads';
import { indexEdges, trafficFlowAt, type EdgeFlowFile } from './traffic-edges';
import { buildEdgeRibbons, cutSimulated, EDGE_CELL_METRES, edgeLooksAt, GAIN_GAMMA, LOOK_STRIDE, prepareEdgeLooks, spreadLooks } from './traffic-ribbons';

const edge = (id: string, flow: number[], dens: number[], speed: number[], lanes = 1, free = 50) => ({ id, osm: 1, name: id, lanes, length: 200, free_kmh: free, coords: [[23.5, 46.75], [23.51, 46.75]] as [number, number][], flow, dens, speed });
const file: EdgeFlowFile = { t0: 57600, step: 60, n: 6, edges: [
  edge('busy', [600, 1200, 1800, 1800, 1200, 600], [10, 40, 125, 140, 60, 20], [48, 30, 6, 5, 20, 45], 2),
  edge('quiet', [0, 60, 0, 60, 0, 0], [0, 1, 0, 1, 0, 0], [0, 50, 0, 50, 0, 0]),
  edge('empty', [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]),
] };

describe('the ribbons of the edges', () => {
  it('lie on the driving side of the line (the right of its direction), two triangles per segment', () => {
    // east, then north
    const r = buildEdgeRibbons([{ coords: [[0, 0], [100, 0], [100, 50]], lanes: 2 }, { coords: [[0, 0], [0, 0.2]], lanes: 1 }]);
    expect(r.vertices).toBe(8);
    expect(r.triangles).toBe(4);
    expect(Array.from(r.normals.slice(0, 2))).toEqual([0, -1]);       // heading east: the right is south
    expect(Array.from(r.normals.slice(8, 10))).toEqual([1, -0]);      // heading north: the right is east
    expect(Array.from(r.across.slice(0, 4))).toEqual([0, 1, 0, 1]);
    expect(Array.from(r.along.slice(0, 8))).toEqual([0, 0, 100, 100, 100, 100, 150, 150]);
    expect(Array.from(r.edge)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);      // the second edge has no length: nothing drawn
    expect(Math.max(...r.index)).toBe(7);
    expect(Array.from(r.lanes.slice(0, 2))).toEqual([2, 2]);
  });
  it('carry the ground heights given', () => {
    const r = buildEdgeRibbons([{ coords: [[0, 0], [10, 0]], lanes: 1, z: [300, 302] }]);
    expect([r.positions[2], r.positions[8]]).toEqual([300.4, 302.4].map((v) => Math.fround(v)));
  });
});

describe('the look of every edge at a moment', () => {
  const L = prepareEdgeLooks(file, 1800), out = new Float32Array(file.edges.length * LOOK_STRIDE);
  const index = indexEdges(file);
  it('is read through trafficFlowAt: the density on the fixed cell, the pace as the speed', () => {
    for (let k = 0; k < file.n; k++) {
      const look = trafficFlowAt(file, index, 'busy', file.t0 + k * 60 + 30)!;
      expect(L.fill[k]).toBeCloseTo(Math.min(1, (look.share * EDGE_CELL_METRES) / look.slot), 6);
      expect(L.speed[k]).toBeCloseTo((look.pace * 50) / 3.6, 5);
      // share / slot is vehicles per metre of lane: the fixed cell holds the same density (up to the jam's)
      expect(L.fill[k]).toBeCloseTo(Math.min(1, (file.edges[0].dens[k] * EDGE_CELL_METRES) / 1000), 2);
    }
  });
  it('brighter where more cars pass (the flow as a 5 minute mean), never over 1, dark where none pass', () => {
    const mean = (k: number) => { const v = file.edges[0].flow.slice(Math.max(0, k - 2), k + 3); return v.reduce((a, b) => a + b, 0) / v.length; };
    for (let k = 0; k < file.n; k++) expect(L.gain[k]).toBeCloseTo(Math.min(1, mean(k) / 1800) ** GAIN_GAMMA, 6);
    expect(Math.max(...L.gain)).toBeLessThanOrEqual(1);
    expect(Array.from(L.gain.slice(2 * file.n, 3 * file.n))).toEqual([0, 0, 0, 0, 0, 0]);
    expect(Array.from(L.fill.slice(2 * file.n, 3 * file.n))).toEqual([0, 0, 0, 0, 0, 0]);
    // the quiet street: one car a minute now and then is a faint, steady light, not a blink
    expect(L.gain[file.n + 2]).toBeGreaterThan(0);
    expect(L.gain[file.n + 2]).toBeLessThan(0.2);
  });
  it('at a minute middle it is that minute; between two middles, between them; held at the window ends', () => {
    expect(edgeLooksAt(L, 57600 + 150, out)).toBe(true);
    expect(out[0]).toBeCloseTo(L.gain[2], 6); expect(out[1]).toBeCloseTo(L.fill[2], 6);
    edgeLooksAt(L, 57600 + 180, out);
    expect(out[0]).toBeCloseTo((L.gain[2] + L.gain[3]) / 2, 6); expect(out[1]).toBeCloseTo((L.fill[2] + L.fill[3]) / 2, 6);
    edgeLooksAt(L, 57600, out); expect(out[0]).toBeCloseTo(L.gain[0], 6);
    edgeLooksAt(L, 57600 + 360, out); expect(out[0]).toBeCloseTo(L.gain[5], 6);
  });
  it('does not step at a minute boundary (ten of them pass every second of the hero step)', () => {
    const a = new Float32Array(out.length), b = new Float32Array(out.length);
    for (let k = 1; k < file.n; k++) {
      edgeLooksAt(L, 57600 + k * 60 - 0.01, a); edgeLooksAt(L, 57600 + k * 60 + 0.01, b);
      // The phase moves (0.5 m), the load is a step by design (a colour class holds its minute); the rest is continuous.
      for (let i = 0; i < a.length; i++) if (i % LOOK_STRIDE !== 3) expect(Math.abs(a[i] - b[i])).toBeLessThan(i % LOOK_STRIDE === 2 ? 0.5 : 0.001);
    }
  });
  it('the lights move on by the minutes own speeds: continuous, never backwards', () => {
    let last = -1;
    for (let tau = 57600; tau <= 57960; tau += 7.5) { edgeLooksAt(L, tau, out); expect(out[2]).toBeGreaterThanOrEqual(last); last = out[2]; }
    edgeLooksAt(L, 57660, out);
    expect(out[2]).toBeCloseTo(L.speed[0] * 60, 3);
    edgeLooksAt(L, 57690, out);
    expect(out[2]).toBeCloseTo(L.speed[0] * 60 + L.speed[1] * 30, 3);
  });
  it('says no outside the simulated window and leaves the buffer alone (the hourly model is drawn, by its name)', () => {
    edgeLooksAt(L, 57700, out);
    const kept = Array.from(out);
    expect(edgeLooksAt(L, 57599.99, out)).toBe(false);
    expect(edgeLooksAt(L, 57960.01, out)).toBe(false);
    expect(edgeLooksAt(L, 8 * 3600, out)).toBe(false);
    expect(Array.from(out)).toEqual(kept);
    expect(trafficFlowAt(file, index, 'busy', 8 * 3600)).toBeNull();
    expect(trafficFlowAt(file, index, 'not an edge', 57700)).toBeNull();
  });
  it('the same time gives the same looks, in any order of asking', () => {
    const a = new Float32Array(out.length), b = new Float32Array(out.length);
    edgeLooksAt(L, 57777.7, a); edgeLooksAt(L, 57900, b); edgeLooksAt(L, 57611, b); edgeLooksAt(L, 57777.7, b);
    expect(Array.from(b)).toEqual(Array.from(a));
  });
  it('spreads each edge look to its vertices', () => {
    edgeLooksAt(L, 57750, out);
    const edgeOf = Uint32Array.from([0, 0, 2, 1]), v = new Float32Array(4 * LOOK_STRIDE);
    spreadLooks(out, edgeOf, v);
    const S = LOOK_STRIDE, at = (a: Float32Array, i: number) => Array.from(a.slice(i * S, (i + 1) * S));
    expect(at(v, 0)).toEqual(at(out, 0));
    expect(at(v, 1)).toEqual(at(out, 0));
    expect(at(v, 2)).toEqual(at(out, 2));
    expect(at(v, 3)).toEqual(at(out, 1));
  });
  it('the load is the travel time index of the minutes round it, weighted by the flow, 0 where nobody drove', () => {
    const e = file.edges[0], k = 3, h = 2;
    let tw = 0, tn = 0;
    for (let j = k - h; j <= Math.min(file.n - 1, k + h); j++) if (e.speed[j] > 0) { const q = Math.max(e.flow[j], 1e-3); tw += q * (e.free_kmh / e.speed[j]); tn += q; }
    expect(L.load[k]).toBeCloseTo(tn ? Math.max(1, tw / tn) : 0, 5);
    expect(Array.from(L.load.slice(2 * file.n, 3 * file.n)).every((x) => x === 0 || x >= 1)).toBe(true);
  });
});

describe('cutSimulated: the hourly ribbons beside the scenario', () => {
  const line = (coords: [number, number][], z?: number[]): RoadLine => ({ coords, width: 8, seed: 0.3, z });
  // one simulated edge along y = 0 from x = 100 to x = 300 (driving east)
  const edges: [number, number][][] = [[[100, 0], [300, 0]]];
  it('takes out the stretch a simulated edge runs along, in either direction, and keeps the rest with its heights', () => {
    const out = cutSimulated([line([[0, 2], [100, 2], [200, 2], [300, 2], [400, 2]], [1, 2, 3, 4, 5])], edges);
    expect(out.map((l) => l.coords)).toEqual([[[0, 2], [100, 2]], [[300, 2], [400, 2]]]);
    expect(out.map((l) => l.z)).toEqual([[1, 2], [4, 5]]);
    expect(out.every((l) => l.width === 8 && l.seed === 0.3)).toBe(true);
    const back = cutSimulated([line([[400, 2], [300, 2], [200, 2], [100, 2], [0, 2]])], edges);
    expect(back.map((l) => l.coords)).toEqual([[[400, 2], [300, 2]], [[100, 2], [0, 2]]]);
  });
  it('keeps a street that crosses it, one that runs beside it further than the tolerance, and everything when there is no scenario', () => {
    const cross = line([[200, -50], [200, 50]]), beside = line([[100, 30], [300, 30]]), far = line([[5000, 0], [5200, 0]]);
    expect(cutSimulated([cross, beside, far], edges)).toHaveLength(3);
    expect(cutSimulated([beside], edges, 40)).toHaveLength(0);
    expect(cutSimulated([cross, beside], [])).toHaveLength(2);
  });
  it('a line wholly on simulated edges leaves nothing', () => {
    expect(cutSimulated([line([[120, 1], [200, 1], [280, 1]])], edges)).toEqual([]);
  });
});
